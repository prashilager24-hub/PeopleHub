ALTER TABLE InterviewRounds
  MODIFY COLUMN status ENUM('Scheduled','Selected','On Hold','Rejected') NOT NULL DEFAULT 'Scheduled';
