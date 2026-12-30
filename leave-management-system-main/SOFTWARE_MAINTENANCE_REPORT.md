# Software Maintenance and Regression Testing

**Project:** Leave Management System  
**Issue selected:** Unsupported leave types are not rejected by the leave-submission API.

## Original code and bug

The original route checked that `leaveType` was present, but not that it matched the allowed leave types:

```js
const { leaveType, startDate, endDate, reason } = req.body;
const start = new Date(startDate), end = new Date(endDate);
if (!leaveType || !reason?.trim() || isNaN(start) || isNaN(end) || end < start)
  return res.status(400).json({ message: 'Enter valid leave dates, type and reason' });
```

The model only accepts `Annual`, `Sick`, `Casual`, or `Unpaid`. An unsupported value such as `Floating` passed the route check and failed later during database validation. The generic error handler then returned HTTP 500 instead of identifying the request as invalid (HTTP 400).

## Modified code

The route now calls a small, independently tested validator before querying the database or creating a leave request:

```js
const request = validateLeaveRequest(req.body);
if (!request)
  return res.status(400).json({ message: 'Enter valid leave dates, type and reason' });
const { leaveType, startDate, endDate, days, reason } = request;
```

`server/src/leave-validation.js` validates the supported leave type, non-empty text reason, and valid chronological dates, and returns normalized dates, the inclusive day count, and a trimmed reason.

## Regression test cases and comparison

Run the three automated tests from the `server` directory with `npm test`.

| Case | Input / expected behavior | Before modification | After modification |
|---|---|---|---|
| Supported type | `Annual`, valid dates, non-empty reason | Accepted by route validation | Accepted and normalized; test passes |
| Unsupported type | `Floating`, valid dates and reason | Passed route validation, then failed model enum validation and surfaced as HTTP 500 | Rejected by request validation as HTTP 400; test passes |
| Reversed dates | `Annual`, end date earlier than start date | Rejected as HTTP 400 | Still rejected as HTTP 400; test passes |

The baseline comparison was confirmed against the original route’s validation condition: it accepted both `Annual` and `Floating` before attempting model validation. The regression tests run without MongoDB and cover the validator directly; the HTTP status outcomes described above follow the route and existing error-handler code.

## Files for submission

- Original implementation: the `Original code and bug` section above.
- Modified implementation: `server/src/index.js` and `server/src/leave-validation.js`.
- Regression tests: `server/test/leave-validation.test.js`.
- Testing report: this document.
