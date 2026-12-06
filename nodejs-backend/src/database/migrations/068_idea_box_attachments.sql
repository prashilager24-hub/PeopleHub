-- Idea Box: supporting files attached to an idea when it is submitted (PDF, Word, Excel, PowerPoint, text, images, videos).
-- Files live in uploads/ideabox under a random name; that folder is NOT served statically: they are read through
-- GET /ideabox/files/:id, which allows the idea's author, the Super Admin and those with All Ideas.
CREATE TABLE IF NOT EXISTS IdeaBoxAttachment (
  AttachmentID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  IdeaID INT NOT NULL,
  FileName VARCHAR(255) NOT NULL,
  StoredName VARCHAR(64) NOT NULL,
  MimeType VARCHAR(150) NULL,
  SizeBytes INT NOT NULL DEFAULT 0,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_IdeaBoxAttachment_Idea (IdeaID)
);
