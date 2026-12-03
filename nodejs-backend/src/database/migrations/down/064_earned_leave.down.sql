-- Undo 064: Earned Leave is switched off (requests already made with it stay in the history).
UPDATE HrmsLeaveType SET IsActive = 0 WHERE Code = 'EL';
