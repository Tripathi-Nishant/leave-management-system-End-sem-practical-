import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Balance, Leave, Audit } from './models.js';

await mongoose.connect(process.env.MONGO_URI);
await Promise.all([User.deleteMany({}),Balance.deleteMany({}),Leave.deleteMany({}),Audit.deleteMany({})]);
const password=await bcrypt.hash('Password@123',12);
const specs=[
 ['Aarav Sharma','employee@demo.com','employee','Engineering'],
 ['Priya Mehta','manager@demo.com','manager','Engineering'],
 ['Riya Kapoor','hr@demo.com','hr','People Operations'],
 ['Kabir Singh','payroll@demo.com','payroll','Finance'],
 ['Ananya Rao','auditor@demo.com','auditor','Compliance'],
 ['System Admin','admin@demo.com','technical_admin','IT']
];
const users=await User.insertMany(specs.map(([name,email,role,department])=>({name,email,role,department,password})));
const [employee,manager]=users;
employee.manager=manager._id; await employee.save();
await Balance.create({employee:employee._id,year:new Date().getFullYear(),annual:18,sick:10,casual:7,unpaid:0});
const now=new Date(); const start=new Date(now.getFullYear(),now.getMonth()+1,5);
await Leave.create({employee:employee._id,leaveType:'Annual',startDate:start,endDate:new Date(start.getTime()+2*86400000),days:3,reason:'Family function',status:'Pending'});
console.log('Seed complete. Demo password: Password@123');
await mongoose.disconnect();
