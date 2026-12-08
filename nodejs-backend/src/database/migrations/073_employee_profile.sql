-- My Profile: the Employee Master Information Sheet.
--   The employee's own details live on HrmsEmployee (one row per person, already used by Onboarding and the birthday feed):
--   the existing Gender, Phone, PersonalEmail, DateOfBirth, BloodGroup, Address, EmergencyName / EmergencyPhone are reused,
--   the rest of the sheet is added here. Lists (education, addresses, previous companies, nominees) are JSON text.
--   Company details (employee id, designation, department, manager, role) stay on Users and are not editable by the employee.
--   Mandatory documents: categories for the marksheets and the previous company's offer letter (Aadhaar, PAN and the relieving
--   letter already exist), so HR can request them in Document Centre and the profile can show them once verified.
ALTER TABLE HrmsEmployee
  ADD COLUMN Birthday DATE NULL AFTER DateOfBirth,
  ADD COLUMN FatherName VARCHAR(120) NULL,
  ADD COLUMN MaritalStatus VARCHAR(20) NULL,
  ADD COLUMN SpouseName VARCHAR(120) NULL,
  ADD COLUMN MarriageDate DATE NULL,
  ADD COLUMN Nationality VARCHAR(60) NULL,
  ADD COLUMN ResidentialStatus VARCHAR(30) NULL,
  ADD COLUMN CountryOfOrigin VARCHAR(60) NULL,
  ADD COLUMN Religion VARCHAR(60) NULL,
  ADD COLUMN PhysicallyChallenged TINYINT(1) NULL,
  ADD COLUMN HeightCm VARCHAR(10) NULL,
  ADD COLUMN WeightKg VARCHAR(10) NULL,
  ADD COLUMN AadhaarNumber VARCHAR(12) NULL,
  ADD COLUMN PanNumber VARCHAR(10) NULL,
  ADD COLUMN BankName VARCHAR(120) NULL,
  ADD COLUMN BankIfsc VARCHAR(11) NULL,
  ADD COLUMN BankAccount VARCHAR(30) NULL,
  ADD COLUMN UanNumber VARCHAR(12) NULL,
  ADD COLUMN PfNumber VARCHAR(30) NULL,
  ADD COLUMN EmergencyRelation VARCHAR(40) NULL,
  ADD COLUMN Education LONGTEXT NULL,          -- JSON {ug: {from, to, institute, area}, pg: {...}}
  ADD COLUMN Addresses LONGTEXT NULL,          -- JSON {present: {name, line, city, state, country, pincode}, permanent: {..., sameAsPresent}}
  ADD COLUMN PreviousCompanies LONGTEXT NULL,  -- JSON [{company, joined, relieved}]
  ADD COLUMN Nominees LONGTEXT NULL,           -- JSON [{relation, name, dob, percent}]
  ADD COLUMN ProfileUpdatedAt DATETIME NULL,
  ADD COLUMN ProfileUpdatedBy INT NULL;

INSERT IGNORE INTO HrmsDocCategory (Code, Description, EmployeeUpload, SortOrder) VALUES
  ('MARKS_10', '10th Marksheet', 1, 28), ('MARKS_12', '12th Marksheet', 1, 29), ('MARKS_UG', 'UG Marksheet', 1, 30),
  ('MARKS_PG', 'PG Marksheet', 1, 31), ('PREV_OFFER', 'Previous Company Offer Letter', 1, 32);
