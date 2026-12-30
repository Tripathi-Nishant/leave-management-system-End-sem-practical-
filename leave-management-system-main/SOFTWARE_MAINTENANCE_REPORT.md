# Software Maintenance & Regression Testing

> **Practical submission · Leave Management System**
>
> **Maintenance task:** Validate leave requests before database operations
> **Regression suite:** 3 cases · Run with `npm test` from `server/`

## Practical checklist

- [x] Identify one bug in the existing module
- [x] Modify the existing leave-submission code
- [x] Prepare three regression test cases
- [x] Compare the behavior before and after the fix
- [x] Include original code, modified code, and test report

## 1. Module and bug identified

The change is in the backend **Leave Requests & Balances** module. The `POST /api/leaves` route originally checked that a leave type was present, but did not check whether it was one of the types supported by the Mongoose model: `Annual`, `Sick`, `Casual`, or `Unpaid`.

For example, a request with `leaveType: "Floating"` passed the route's validation. It then failed model validation during database creation, and the generic error handler returned **HTTP 500**. An invalid client request should instead be rejected immediately with **HTTP 400**.

## 2. Original code

This is the original leave-submission route before the change:

```js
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
```

**Root cause:** The route validated date order, dates, and reason, but treated any non-empty `leaveType` as valid. The model's enum was only checked later, during persistence.

## 3. Modified code

The route now calls a validator before querying balances or creating a database record. Invalid request data uses the route's existing HTTP 400 response.

### Updated route in `server/src/index.js`

The module imports the validator:

```js
import { validateLeaveRequest } from './leave-validation.js';
```

The complete updated route is:

```js
api.post('/leaves', protect, allow('employee'), async (req,res) => {
  const request=validateLeaveRequest(req.body);
  if(!request)
    return res.status(400).json({message:'Enter valid leave dates, type and reason'});
  const { leaveType,startDate,endDate,days,reason }=request;
  const balance=await Balance.findOne({employee:req.user._id,year:startDate.getFullYear()});
  const key=leaveType.toLowerCase();
  if(leaveType!=='Unpaid' && balance && (balance[key] ?? 0)<days)
    return res.status(400).json({message:'Insufficient leave balance for this request'});
  const overlap=await Leave.findOne({employee:req.user._id,status:{$in:['Pending','Approved']},startDate:{$lte:endDate},endDate:{$gte:startDate}});
  if(overlap) return res.status(409).json({message:'This request overlaps an existing leave'});
  const leave=await Leave.create({employee:req.user._id,leaveType,startDate,endDate,days,reason});
  await audit(req.user._id,'LEAVE_SUBMITTED','Leave',leave._id,{days,leaveType});
  res.status(201).json(leave);
});
```

### New validator in `server/src/leave-validation.js`

```js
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
```

The validator accepts only supported leave types, valid chronological dates, and a non-empty reason. It returns normalized `Date` values, an inclusive day count, and a trimmed reason; otherwise it returns `null`.

## 4. Three regression test cases

The tests are in `server/test/leave-validation.test.js`. They use Node's built-in test runner and do not require MongoDB.

| # | Test case | Input | Expected result |
|---|---|---|---|
| 1 | Supported leave type | `Annual`, October 1–2, 2026, reason with surrounding spaces | Accepted; two days calculated and reason trimmed |
| 2 | Unsupported leave type | `Floating`, valid one-day dates and reason | Rejected (`null`), so the route returns HTTP 400 before database creation |
| 3 | End date before start date | `Annual`, October 2–1, 2026, valid reason | Rejected (`null`), so the route returns HTTP 400 |

### Complete test code

```js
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
```

Run the regression suite:

```bash
cd server
npm test
```

## 5. Before-and-after results

| Case | Before modification | After modification |
|---|---|---|
| Supported `Annual` request | Passed the original route validation | Accepted with normalized dates, two days, and trimmed reason; **PASS** |
| Unsupported `Floating` request | Passed route validation, then failed the model enum during persistence; generic handler returned **HTTP 500** | Rejected by request validation before persistence; route returns **HTTP 400**; **PASS** |
| Reversed dates | Rejected by the route as **HTTP 400** | Still rejected as **HTTP 400**; **PASS** |

**Observed automated result after the change:** 3 tests passed, 0 failed. The before-change behavior was checked against the original route's validation condition; the tests themselves run against the updated validator. The end-to-end HTTP response codes are derived from the route and existing error handler; these focused tests do not start the API or connect to MongoDB.

## Submission files

- **Original code:** Section 2
- **Modified route and validator:** Section 3
- **Three test cases and complete test source:** Section 4
- **Testing report and comparison:** Section 5
- **Runnable test file:** `server/test/leave-validation.test.js`
