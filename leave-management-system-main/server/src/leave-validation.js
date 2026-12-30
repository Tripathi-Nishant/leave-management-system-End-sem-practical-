const leaveTypes = ['Annual', 'Sick', 'Casual', 'Unpaid'];

export function validateLeaveRequest({ leaveType, startDate, endDate, reason } = {}) {
  if (!leaveTypes.includes(leaveType) || typeof reason !== 'string' || !reason.trim()) {
    return null;
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  if (!startDate || !endDate || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return null;
  }

  return {
    leaveType,
    startDate: start,
    endDate: end,
    days: Math.floor((end - start) / 86400000) + 1,
    reason: reason.trim()
  };
}
