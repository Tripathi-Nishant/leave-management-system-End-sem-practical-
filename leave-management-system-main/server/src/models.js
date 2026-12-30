import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['employee','manager','hr','payroll','auditor','technical_admin'], default: 'employee' },
  department: { type: String, default: 'General' },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const leaveSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  leaveType: { type: String, enum: ['Annual','Sick','Casual','Unpaid'], required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  days: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, maxlength: 500 },
  status: { type: String, enum: ['Pending','Approved','Rejected','Cancelled'], default: 'Pending' },
  approver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decisionNote: { type: String, default: '' },
  decidedAt: Date
}, { timestamps: true });

const balanceSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  year: { type: Number, required: true },
  annual: { type: Number, default: 18 },
  sick: { type: Number, default: 10 },
  casual: { type: Number, default: 7 },
  unpaid: { type: Number, default: 0 }
}, { timestamps: true });
balanceSchema.index({ employee: 1, year: 1 }, { unique: true });

const auditSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: String,
  entity: String,
  entityId: String,
  details: mongoose.Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now, immutable: true }
});

export const User = mongoose.model('User', userSchema);
export const Leave = mongoose.model('Leave', leaveSchema);
export const Balance = mongoose.model('Balance', balanceSchema);
export const Audit = mongoose.model('Audit', auditSchema);
