CREATE TABLE IF NOT EXISTS NewHireNotifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  hire_name   VARCHAR(200) NOT NULL,
  role        VARCHAR(200) NOT NULL,
  doj         DATE NOT NULL,
  teams       VARCHAR(100) NOT NULL,
  status      ENUM('Draft','Scheduled','Delivered','Pending') NOT NULL DEFAULT 'Delivered',
  created_by  VARCHAR(200),
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
