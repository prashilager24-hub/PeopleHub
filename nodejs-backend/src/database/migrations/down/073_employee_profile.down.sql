ALTER TABLE HrmsEmployee
  DROP COLUMN Birthday, DROP COLUMN FatherName, DROP COLUMN MaritalStatus, DROP COLUMN SpouseName, DROP COLUMN MarriageDate,
  DROP COLUMN Nationality, DROP COLUMN ResidentialStatus, DROP COLUMN CountryOfOrigin, DROP COLUMN Religion, DROP COLUMN PhysicallyChallenged,
  DROP COLUMN HeightCm, DROP COLUMN WeightKg, DROP COLUMN AadhaarNumber, DROP COLUMN PanNumber, DROP COLUMN BankName, DROP COLUMN BankIfsc,
  DROP COLUMN BankAccount, DROP COLUMN UanNumber, DROP COLUMN PfNumber, DROP COLUMN EmergencyRelation, DROP COLUMN Education,
  DROP COLUMN Addresses, DROP COLUMN PreviousCompanies, DROP COLUMN Nominees, DROP COLUMN ProfileUpdatedAt, DROP COLUMN ProfileUpdatedBy;
DELETE FROM HrmsDocCategory WHERE Code IN ('MARKS_10', 'MARKS_12', 'MARKS_UG', 'MARKS_PG', 'PREV_OFFER');
DELETE FROM SchemaMigration WHERE Name = '073_employee_profile.sql';
