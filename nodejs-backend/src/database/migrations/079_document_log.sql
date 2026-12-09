-- Document Centre (2026-12-09): a log of everything that happens to an employee document, shown as a conversation
-- (Document log). One row per step: requested, uploaded, signed copy sent, approved, sent back, published, unpublished,
-- acknowledged. Files: JSON [{id, name, size}] as they were at that step (a sent-back file is removed, its name stays).
-- RequestID ties an employee's upload to the HR Team's request, so a re-upload after a send back keeps the earlier steps.
CREATE TABLE IF NOT EXISTS HrmsDocumentEvent (
  EventID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  DocumentID INT NULL,
  RequestID INT NULL,
  Kind VARCHAR(30) NOT NULL,
  ActorID INT NULL,
  Note TEXT NULL,
  Files TEXT NULL,
  Detail VARCHAR(30) NULL,
  At DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_HrmsDocumentEvent_Doc (DocumentID),
  KEY IX_HrmsDocumentEvent_Req (RequestID)
);

-- the past, from what is stored today
INSERT INTO HrmsDocumentEvent (DocumentID, RequestID, Kind, ActorID, Note, At)
SELECT k.DocumentID, k.RequestID, 'REQUESTED', k.RequestedBy, CASE WHEN k.Note LIKE 'Sent back:%' THEN NULL ELSE k.Note END, k.RequestedAt
  FROM HrmsDocRequest k;

INSERT INTO HrmsDocumentEvent (DocumentID, RequestID, Kind, ActorID, Note, Files, Detail, At)
SELECT d.DocumentID, k.RequestID, IF(d.UploadedBy = d.UserID, 'UPLOADED_EMP', 'UPLOADED_HR'), d.UploadedBy, d.Description,
       COALESCE(
         (SELECT CONCAT('[', GROUP_CONCAT(JSON_OBJECT('id', f.FileID, 'name', f.FileName, 'size', f.SizeBytes) ORDER BY df.SortOrder, df.FileID), ']')
            FROM HrmsDocumentFile df JOIN HrmsFile f ON f.FileID = df.FileID WHERE df.DocumentID = d.DocumentID),
         (SELECT CONCAT('[', JSON_OBJECT('id', f.FileID, 'name', f.FileName, 'size', f.SizeBytes), ']') FROM HrmsFile f WHERE f.FileID = d.FileID)),
       IF(d.UploadedBy <> d.UserID, IF(d.IsPublished = 1, 'PUBLISHED', 'KEPT'), NULL), d.UploadedAt
  FROM HrmsDocument d LEFT JOIN HrmsDocRequest k ON k.DocumentID = d.DocumentID
 WHERE d.Scope = 'EMPLOYEE' AND d.IsDeleted = 0;

INSERT INTO HrmsDocumentEvent (DocumentID, RequestID, Kind, ActorID, Note, Detail, At)
SELECT d.DocumentID, k.RequestID, 'APPROVED', d.VerifiedBy, d.Remarks, IF(d.IsPublished = 1, 'PUBLISHED', 'KEPT'), d.VerifiedAt
  FROM HrmsDocument d LEFT JOIN HrmsDocRequest k ON k.DocumentID = d.DocumentID
 WHERE d.Scope = 'EMPLOYEE' AND d.IsDeleted = 0 AND d.UploadedBy = d.UserID AND d.Status = 'VERIFIED' AND d.VerifiedAt IS NOT NULL;

INSERT INTO HrmsDocumentEvent (DocumentID, Kind, ActorID, Note, Files, At)
SELECT r.DocumentID, 'REPLY_SENT', r.UserID, r.Note,
       (SELECT CONCAT('[', JSON_OBJECT('id', f.FileID, 'name', f.FileName, 'size', f.SizeBytes), ']') FROM HrmsFile f WHERE f.FileID = r.FileID), r.RepliedAt
  FROM HrmsDocumentReply r JOIN HrmsDocument d ON d.DocumentID = r.DocumentID AND d.IsDeleted = 0;

INSERT INTO HrmsDocumentEvent (DocumentID, Kind, ActorID, Note, Detail, At)
SELECT r.DocumentID, IF(r.Status = 'VERIFIED', 'REPLY_APPROVED', 'REPLY_SENT_BACK'), r.VerifiedBy, r.Remarks,
       IF(r.Status = 'VERIFIED', IF(r.IsPublished = 1, 'PUBLISHED', 'KEPT'), NULL), r.VerifiedAt
  FROM HrmsDocumentReply r JOIN HrmsDocument d ON d.DocumentID = r.DocumentID AND d.IsDeleted = 0
 WHERE r.Status IN ('VERIFIED', 'REJECTED') AND r.VerifiedAt IS NOT NULL;

INSERT INTO HrmsDocumentEvent (DocumentID, Kind, ActorID, At)
SELECT a.DocumentID, 'ACKNOWLEDGED', a.UserID, a.AckAt
  FROM HrmsDocumentAck a JOIN HrmsDocument d ON d.DocumentID = a.DocumentID AND d.Scope = 'EMPLOYEE' AND d.IsDeleted = 0;
