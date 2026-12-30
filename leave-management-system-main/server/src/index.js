import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, Leave, Balance, Audit } from './models.js';
import { protect, allow } from './middleware.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 40 }));
const api = express.Router();
app.use('/api', api);

const audit = (actor, action, entity, entityId, details={}) =>
  Audit.create({ actor, action, entity, entityId: String(entityId || ''), details });

api.get('/health', (_,res)=>res.json({ status:'ok', service:'leave-management-api' }));

api.post('/auth/login', async (req,res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email || '').toLowerCase() }).select('+password');
  if (!user || !user.active || !(await bcrypt.compare(password || '', user.password)))
    return res.status(401).json({ message:'Email or password is incorrect' });
  const token = jwt.sign({ id:user._id }, process.env.JWT_SECRET, { expiresIn:'8h' });
  res.json({ token, user:{ id:user._id, name:user.name, email:user.email, role:user.role, department:user.department } });
});
api.get('/auth/me', protect, (req,res)=>res.json({ user:{ id:req.user._id, name:req.user.name, email:req.user.email, role:req.user.role, department:req.user.department } }));

api.get('/dashboard', protect, async (req,res) => {
  const role=req.user.role;
  const filter = role==='employee' ? { employee:req.user._id } : {};
  const [total,pending,approved,rejected,users,latest] = await Promise.all([
    Leave.countDocuments(filter), Leave.countDocuments({...filter,status:'Pending'}),
    Leave.countDocuments({...filter,status:'Approved'}), Leave.countDocuments({...filter,status:'Rejected'}),
    ['hr','technical_admin'].includes(role) ? User.countDocuments({active:true}) : Promise.resolve(null),
    Leave.find(filter).populate('employee','name department').sort({createdAt:-1}).limit(6)
  ]);
  let balance=null;
  if(role==='employee') balance=await Balance.findOne({employee:req.user._id,year:new Date().getFullYear()});
  res.json({stats:{total,pending,approved,rejected,users},balance,latest});
});

api.get('/leaves', protect, async (req,res) => {
  const query={};
  if(req.user.role==='employee') query.employee=req.user._id;
  else if(req.user.role==='manager') {
    const reports=await User.find({manager:req.user._id}).select('_id');
    query.employee={$in:reports.map(x=>x._id)};
  }
  if(req.query.status) query.status=req.query.status;
  const rows=await Leave.find(query).populate('employee','name email department').populate('approver','name').sort({createdAt:-1});
  res.json(rows);
});
api.post('/leaves', protect, allow('employee'), async (req,res) => {
  const { leaveType,startDate,endDate,reason }=req.body;
  const start=new Date(startDate), end=new Date(endDate);
  if(!leaveType || !reason?.trim() || isNaN(start) || isNaN(end) || end<start)
    return res.status(400).json({message:'Enter valid leave dates, type and reason'});
  const days=Math.floor((end-start)/86400000)+1;
  const balance=await Balance.findOne({employee:req.user._id,year:start.getFullYear()});
  const key=leaveType.toLowerCase();
  if(leaveType!=='Unpaid' && balance && (balance[key] ?? 0)<days)
    return res.status(400).json({message:'Insufficient leave balance for this request'});
  const overlap=await Leave.findOne({employee:req.user._id,status:{$in:['Pending','Approved']},startDate:{$lte:end},endDate:{$gte:start}});
  if(overlap) return res.status(409).json({message:'This request overlaps an existing leave'});
  const leave=await Leave.create({employee:req.user._id,leaveType,startDate:start,endDate:end,days,reason:reason.trim()});
  await audit(req.user._id,'LEAVE_SUBMITTED','Leave',leave._id,{days,leaveType});
  res.status(201).json(leave);
});
api.patch('/leaves/:id/decision', protect, allow('manager','hr'), async (req,res) => {
  const { status, decisionNote='' }=req.body;
  if(!['Approved','Rejected'].includes(status)) return res.status(400).json({message:'Invalid decision'});
  const leave=await Leave.findById(req.params.id);
  if(!leave) return res.status(404).json({message:'Request not found'});
  if(leave.status!=='Pending') return res.status(409).json({message:'Request has already been decided'});
  if(req.user.role==='manager') {
    const employee=await User.findById(leave.employee);
    if(!employee || String(employee.manager)!==String(req.user._id)) return res.status(403).json({message:'Not assigned to this employee'});
  }
  leave.status=status; leave.approver=req.user._id; leave.decisionNote=decisionNote; leave.decidedAt=new Date();
  await leave.save();
  if(status==='Approved') {
    const balance=await Balance.findOne({employee:leave.employee,year:leave.startDate.getFullYear()});
    const key=leave.leaveType.toLowerCase();
    if(balance && leave.leaveType!=='Unpaid') {
      if(balance[key]<leave.days) { leave.status='Pending'; leave.approver=null; await leave.save(); return res.status(400).json({message:'Insufficient balance at approval time'}); }
      balance[key]-=leave.days; await balance.save();
    }
  }
  await audit(req.user._id,`LEAVE_${status.toUpperCase()}`,'Leave',leave._id,{decisionNote});
  res.json(leave);
});
api.patch('/leaves/:id/cancel', protect, async (req,res) => {
  const leave=await Leave.findOne({_id:req.params.id,employee:req.user._id});
  if(!leave || !['Pending','Approved'].includes(leave.status)) return res.status(404).json({message:'Request cannot be cancelled'});
  if(leave.status==='Approved') {
    const b=await Balance.findOne({employee:req.user._id,year:leave.startDate.getFullYear()});
    const key=leave.leaveType.toLowerCase(); if(b && leave.leaveType!=='Unpaid') { b[key]+=leave.days; await b.save(); }
  }
  leave.status='Cancelled'; await leave.save(); await audit(req.user._id,'LEAVE_CANCELLED','Leave',leave._id);
  res.json(leave);
});

api.get('/balances', protect, async (req,res) => {
  const filter=req.user.role==='employee'?{employee:req.user._id}:{};
  res.json(await Balance.find(filter).populate('employee','name email department').sort({year:-1}));
});
api.get('/users', protect, allow('hr','technical_admin','auditor'), async (req,res) =>
  res.json(await User.find().select('-password').populate('manager','name').sort({name:1})));
api.post('/users', protect, allow('hr','technical_admin'), async (req,res) => {
  const {name,email,password,role,department,manager}=req.body;
  if(!name || !email || !password || !role) return res.status(400).json({message:'Name, email, password and role are required'});
  const user=await User.create({name,email,password:await bcrypt.hash(password,12),role,department,manager:manager||null});
  await Balance.create({employee:user._id,year:new Date().getFullYear()});
  await audit(req.user._id,'USER_CREATED','User',user._id,{role});
  res.status(201).json({id:user._id,name:user.name,email:user.email,role:user.role,department:user.department});
});
api.patch('/balances/:id', protect, allow('hr'), async (req,res) => {
  const allowed=['annual','sick','casual','unpaid'];
  const update={}; for(const k of allowed) if(req.body[k]!==undefined) update[k]=Math.max(0,Number(req.body[k]));
  const b=await Balance.findByIdAndUpdate(req.params.id,update,{new:true});
  if(!b) return res.status(404).json({message:'Balance not found'});
  await audit(req.user._id,'BALANCE_CORRECTED','Balance',b._id,update); res.json(b);
});
api.get('/audit', protect, allow('auditor','hr','technical_admin'), async (req,res) =>
  res.json(await Audit.find().populate('actor','name email').sort({createdAt:-1}).limit(250)));
api.get('/payroll/export', protect, allow('payroll','hr'), async (req,res) => {
  const rows=await Leave.find({status:'Approved'}).populate('employee','name email department').sort({startDate:1});
  const quote=v=>`"${String(v??'').replaceAll('"','""')}"`;
  const csv=['Employee,Email,Department,Leave Type,Start Date,End Date,Days,Status',...rows.map(l=>[l.employee?.name,l.employee?.email,l.employee?.department,l.leaveType,l.startDate.toISOString().slice(0,10),l.endDate.toISOString().slice(0,10),l.days,l.status].map(quote).join(','))].join('\n');
  res.setHeader('Content-Type','text/csv'); res.setHeader('Content-Disposition','attachment; filename=approved-leave-export.csv'); res.send(csv);
});
api.get('/integrations/status', protect, allow('hr','payroll','technical_admin','auditor'), (_,res)=>res.json([
  {name:'Identity Provider / SSO',status:'Adapter ready',description:'Authentication and identity'},
  {name:'HRIS',status:'Adapter ready',description:'Employee and reporting data'},
  {name:'Email Service',status:'Not configured',description:'Notifications'},
  {name:'Payroll System',status:'Export available',description:'Approved leave export'},
  {name:'Calendar Service',status:'Optional',description:'Approved absence dates only'}
]));

app.use((err,req,res,next)=>{ console.error(err); res.status(err.code===11000?409:500).json({message:err.code===11000?'Email already exists':'Server error'}); });
const port=process.env.PORT||5000;
mongoose.connect(process.env.MONGO_URI).then(()=>app.listen(port,()=>console.log(`API running on ${port}`))).catch(err=>{console.error('MongoDB connection failed',err);process.exit(1)});
