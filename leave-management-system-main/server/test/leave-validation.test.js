import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLeaveRequest } from '../src/leave-validation.js';

test('accepts a supported leave type and returns normalized request data', () => {
  const result = validateLeaveRequest({
    leaveType: 'Annual',
    startDate: '2026-10-01',
    endDate: '2026-10-02',
    reason: '  Family event  '
  });

  assert.deepEqual(result, {
    leaveType: 'Annual',
    startDate: new Date('2026-10-01'),
    endDate: new Date('2026-10-02'),
    days: 2,
    reason: 'Family event'
  });
});

test('rejects a leave type that is not in the supported model enum', () => {
  assert.equal(validateLeaveRequest({
    leaveType: 'Floating',
    startDate: '2026-10-01',
    endDate: '2026-10-01',
    reason: 'Personal'
  }), null);
});

test('rejects a request whose end date is before its start date', () => {
  assert.equal(validateLeaveRequest({
    leaveType: 'Annual',
    startDate: '2026-10-02',
    endDate: '2026-10-01',
    reason: 'Personal'
  }), null);
});
