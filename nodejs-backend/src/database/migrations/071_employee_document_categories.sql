-- Document Centre → Employee Documents: the categories HR files a document under (Pay Slip, Offer Letter, ...) are a list
-- HR can add to and remove from (HrmsDocCategory), and a document can carry a short description.
CREATE TABLE IF NOT EXISTS HrmsDocCategory (
  Code VARCHAR(40) NOT NULL,
  Description VARCHAR(120) NOT NULL,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  SortOrder INT NOT NULL DEFAULT 0,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (Code)
);

INSERT IGNORE INTO HrmsDocCategory (Code, Description, SortOrder) VALUES
  ('PAY_SLIP', 'Pay Slip', 1), ('OFFER_LETTER', 'Offer Letter', 2), ('APPOINTMENT_LETTER', 'Appointment Letter', 3),
  ('CONFIRMATION_LETTER', 'Confirmation Letter', 4), ('HIKE_LETTER', 'Hike Letter', 5), ('VARIABLE_PAY_LETTER', 'Variable Pay Letter', 6),
  ('APPRAISAL_LETTER', 'Appraisal Letter', 7), ('RELIEVING_LETTER', 'Relieving Letter', 8), ('BACKGROUND_VERIFICATION', 'Background Verification', 9),
  ('PREV_EMP', 'Previous Employment', 10), ('QUAL', 'Qualification', 11), ('REGISTRATION', 'Registration Detail', 12),
  ('TAPMIND_DOCS', 'TapMind Documents', 13), ('VC', 'Vaccination Certificate', 14), ('OTHER', 'Other', 99);

ALTER TABLE HrmsDocument ADD COLUMN Description VARCHAR(500) NULL AFTER Title;
