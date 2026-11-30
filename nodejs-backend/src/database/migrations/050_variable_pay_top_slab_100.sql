-- Variable Pay policy (user's decision 2026-11-30): a PMS score of 100% or more pays exactly 100% variable pay
-- (no longer "at the score, up to 120%"). Above 120% the employee is offered Performance Bonus instead.
-- Changes the saved policy (Policy & Slabs) where its top slab still pays at the score with the 120% cap.
-- Variable pay already appealed or approved keeps its saved amount.
UPDATE AppSetting
   SET SettingValue = REPLACE(SettingValue, '"payout":null,"cap":120}', '"payout":100}')
 WHERE SettingKey = 'variablePaySlabs' AND SettingValue LIKE '%"payout":null,"cap":120}%';
