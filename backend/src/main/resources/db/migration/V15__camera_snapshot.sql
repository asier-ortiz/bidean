-- When each camera's latest snapshot was taken, as its publisher's Last-Modified says: asked every
-- few minutes (CameraSnapshots), null until known. The web leaves out the cameras that have published
-- nothing for over a day, rather than show a picture of the road days or years old.
ALTER TABLE camera ADD COLUMN image_at TIMESTAMPTZ;
