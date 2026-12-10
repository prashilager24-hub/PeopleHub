-- L&D (Learning & Development) module tables
-- Pages: Training Modules, Module Detail, Trainee List, Employee Feedback,
--        Candidate Feedback, Confirmation Report, Settings (categories/templates/schedule/escalations)

CREATE TABLE IF NOT EXISTS LdCategories (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ld_cat_name (name)
);

CREATE TABLE IF NOT EXISTS LdSubCategories (
  id INT NOT NULL AUTO_INCREMENT,
  category_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ld_sub (category_id, name),
  KEY IX_LdSub_Cat (category_id),
  CONSTRAINT fk_ldsub_cat FOREIGN KEY (category_id) REFERENCES LdCategories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS LdModules (
  id INT NOT NULL AUTO_INCREMENT,
  title VARCHAR(200) NOT NULL,
  category_id INT NULL,
  subcategory_id INT NULL,
  description TEXT NULL,
  duration_hours DECIMAL(5,1) NULL,
  status ENUM('Draft','Active','Archived') NOT NULL DEFAULT 'Draft',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY IX_LdMod_Cat (category_id),
  KEY IX_LdMod_Sub (subcategory_id),
  KEY IX_LdMod_Status (status),
  CONSTRAINT fk_ldmod_cat FOREIGN KEY (category_id) REFERENCES LdCategories(id) ON DELETE SET NULL,
  CONSTRAINT fk_ldmod_sub FOREIGN KEY (subcategory_id) REFERENCES LdSubCategories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS LdMaterials (
  id INT NOT NULL AUTO_INCREMENT,
  module_id INT NOT NULL,
  type ENUM('Video','PDF','Document','Presentation','Link') NOT NULL,
  file_name VARCHAR(300) NOT NULL,
  file_url VARCHAR(1000) NULL,
  storage_path VARCHAR(500) NULL,
  uploaded_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY IX_LdMat_Module (module_id),
  CONSTRAINT fk_ldmat_mod FOREIGN KEY (module_id) REFERENCES LdModules(id) ON DELETE CASCADE
);

-- One row per new joiner enrolled in the L&D program
CREATE TABLE IF NOT EXISTS LdTrainees (
  id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  trainer_user_id INT NULL,
  rm_user_id INT NULL,
  joining_date DATE NOT NULL,
  department VARCHAR(100) NULL,
  assigned_by INT NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('Active','Completed','Dropped') NOT NULL DEFAULT 'Active',
  PRIMARY KEY (id),
  UNIQUE KEY uq_ld_trainee_user (user_id),
  KEY IX_LdTrainee_Trainer (trainer_user_id),
  KEY IX_LdTrainee_Status (status)
);

-- Module assignments (which modules a trainee must complete)
CREATE TABLE IF NOT EXISTS LdTraineeModules (
  id INT NOT NULL AUTO_INCREMENT,
  trainee_id INT NOT NULL,
  module_id INT NOT NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  status ENUM('Assigned','In Progress','Completed') NOT NULL DEFAULT 'Assigned',
  PRIMARY KEY (id),
  UNIQUE KEY uq_ldtm (trainee_id, module_id),
  KEY IX_LdTM_Mod (module_id),
  CONSTRAINT fk_ldtm_trainee FOREIGN KEY (trainee_id) REFERENCES LdTrainees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ldtm_mod FOREIGN KEY (module_id) REFERENCES LdModules(id) ON DELETE CASCADE
);

-- Feedback submissions (trainer fills 30/60/90; candidate fills W2/M3)
CREATE TABLE IF NOT EXISTS LdFeedback (
  id INT NOT NULL AUTO_INCREMENT,
  trainee_id INT NOT NULL,
  milestone ENUM('W2','30','60','90','M3') NOT NULL,
  type ENUM('trainer','candidate') NOT NULL,
  submitted_by INT NULL,
  -- trainer → employee ratings
  tech_skill TINYINT NULL,
  learning_pace TINYINT NULL,
  attitude TINYINT NULL,
  attendance TINYINT NULL,
  communication TINYINT NULL,
  -- candidate → trainer/manager ratings
  trainer_support TINYINT NULL,
  manager_accessibility TINYINT NULL,
  manager_expectations TINYINT NULL,
  -- text fields
  strengths TEXT NULL,
  areas_to_improve TEXT NULL,
  role_clear VARCHAR(50) NULL,
  recommendation VARCHAR(50) NULL,
  is_at_risk TINYINT(1) NOT NULL DEFAULT 0,
  submitted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ldfb (trainee_id, milestone, type),
  KEY IX_LdFb_Trainee (trainee_id),
  CONSTRAINT fk_ldfb_trainee FOREIGN KEY (trainee_id) REFERENCES LdTrainees(id) ON DELETE CASCADE
);

-- Confirmation record (RM + HR decisions at end of probation)
CREATE TABLE IF NOT EXISTS LdConfirmation (
  id INT NOT NULL AUTO_INCREMENT,
  trainee_id INT NOT NULL,
  rm_decision ENUM('Confirm','Extend','PIP') NULL,
  rm_notes TEXT NULL,
  rm_decided_by INT NULL,
  rm_decided_at DATETIME NULL,
  hr_decision ENUM('Confirm','Extend','PIP') NULL,
  hr_notes TEXT NULL,
  hr_decided_by INT NULL,
  hr_decided_at DATETIME NULL,
  status ENUM('Pending','RM Done','Confirmed','Extended','PIP') NOT NULL DEFAULT 'Pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ldconf_trainee (trainee_id),
  CONSTRAINT fk_ldconf_trainee FOREIGN KEY (trainee_id) REFERENCES LdTrainees(id) ON DELETE CASCADE
);

-- Settings: feedback form templates
CREATE TABLE IF NOT EXISTS LdTemplates (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(200) NOT NULL,
  applies_to VARCHAR(100) NULL,
  questions JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

-- Settings: schedule rules (which day from joining each milestone fires)
CREATE TABLE IF NOT EXISTS LdScheduleRules (
  id INT NOT NULL AUTO_INCREMENT,
  milestone VARCHAR(10) NOT NULL,
  label VARCHAR(10) NOT NULL,
  milestone_name VARCHAR(100) NOT NULL,
  trigger_day INT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ldsch_milestone (milestone)
);

-- Settings: escalation rules
CREATE TABLE IF NOT EXISTS LdEscalationRules (
  id INT NOT NULL AUTO_INCREMENT,
  event VARCHAR(200) NOT NULL,
  overdue_days INT NOT NULL,
  notify_role VARCHAR(100) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

-- ── Seed default data ─────────────────────────────────────────────────────────

INSERT IGNORE INTO LdCategories (name) VALUES
  ('Compliance'), ('Technical'), ('Leadership'), ('Soft Skills'), ('Onboarding');

INSERT IGNORE INTO LdSubCategories (category_id, name)
SELECT id, sub FROM LdCategories
JOIN (
  SELECT 'Compliance' AS cat, 'POSH' AS sub UNION ALL
  SELECT 'Compliance', 'Data Privacy' UNION ALL
  SELECT 'Compliance', 'Information Security' UNION ALL
  SELECT 'Compliance', 'Code of Conduct' UNION ALL
  SELECT 'Technical', 'React' UNION ALL
  SELECT 'Technical', 'Node.js' UNION ALL
  SELECT 'Technical', 'Python' UNION ALL
  SELECT 'Technical', 'DevOps' UNION ALL
  SELECT 'Technical', 'QA' UNION ALL
  SELECT 'Technical', 'Database' UNION ALL
  SELECT 'Leadership', 'People Management' UNION ALL
  SELECT 'Leadership', 'Conflict Resolution' UNION ALL
  SELECT 'Leadership', 'Strategic Thinking' UNION ALL
  SELECT 'Soft Skills', 'Communication' UNION ALL
  SELECT 'Soft Skills', 'Time Management' UNION ALL
  SELECT 'Soft Skills', 'Presentation' UNION ALL
  SELECT 'Soft Skills', 'Negotiation' UNION ALL
  SELECT 'Onboarding', 'Company Overview' UNION ALL
  SELECT 'Onboarding', 'Tools & Systems' UNION ALL
  SELECT 'Onboarding', 'Culture & Values'
) AS seeds ON LdCategories.name = seeds.cat;

INSERT IGNORE INTO LdScheduleRules (milestone, label, milestone_name, trigger_day) VALUES
  ('W2',  'W2',  'Week 2 (Candidate)',  14),
  ('30',  '30',  '30-Day (Trainer)',    30),
  ('60',  '60',  '60-Day (Trainer)',    60),
  ('90',  '90',  '90-Day (Trainer)',    90),
  ('M3',  'M3',  'Month 3 (Candidate)', 85);

INSERT IGNORE INTO LdEscalationRules (event, overdue_days, notify_role, enabled) VALUES
  ('Trainer feedback overdue', 3, 'Reporting Manager', 1),
  ('Trainer feedback overdue', 7, 'L&D Admin',         1),
  ('RM recommendation overdue', 5, 'HR',               1),
  ('HR approval overdue', 3, 'L&D Admin',              0);

INSERT IGNORE INTO LdTemplates (name, applies_to, questions) VALUES
  ('Standard 30/60/90 Feedback', '30 / 60 / 90 days', JSON_ARRAY(
    JSON_OBJECT('id',1,'text','Technical skill','type','rating'),
    JSON_OBJECT('id',2,'text','Learning pace','type','rating'),
    JSON_OBJECT('id',3,'text','Attitude','type','rating'),
    JSON_OBJECT('id',4,'text','Attendance','type','rating'),
    JSON_OBJECT('id',5,'text','Communication','type','rating'),
    JSON_OBJECT('id',6,'text','Strengths','type','text'),
    JSON_OBJECT('id',7,'text','Areas to improve','type','text'),
    JSON_OBJECT('id',8,'text','Recommendation','type','select','options',JSON_ARRAY('On track','Needs support','At risk'))
  )),
  ('Week 2 Check-in (Candidate)', 'Week 2', JSON_ARRAY(
    JSON_OBJECT('id',9,'text','Trainer explained role clearly','type','rating'),
    JSON_OBJECT('id',10,'text','Trainer support','type','rating'),
    JSON_OBJECT('id',11,'text','Manager accessibility','type','rating'),
    JSON_OBJECT('id',12,'text','Manager set clear expectations','type','rating'),
    JSON_OBJECT('id',13,'text','Is your role clear?','type','select','options',JSON_ARRAY('Yes, fully','Mostly','Not really')),
    JSON_OBJECT('id',14,'text','What could be better?','type','text')
  ));
