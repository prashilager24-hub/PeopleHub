-- Earned Leave joins the leave types (My Space shows Earned, Sick, WFH and Comp-off).
INSERT IGNORE INTO HrmsLeaveType (Code, Name, YearlyQuota, Accrual, IsPaid, CountsAsWorking, Color, SortOrder) VALUES ('EL', 'Earned Leave', 15, 'MONTHLY', 1, 0, 'emerald', 1);
UPDATE HrmsLeaveType SET SortOrder = 2 WHERE Code = 'CL';
UPDATE HrmsLeaveType SET SortOrder = 3 WHERE Code = 'SL';
UPDATE HrmsLeaveType SET SortOrder = 4 WHERE Code = 'WFH';
UPDATE HrmsLeaveType SET SortOrder = 5 WHERE Code = 'CO';
