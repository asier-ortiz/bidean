-- A pass has a province, to list the passes of each, and may have no place: the bulletin gives two
-- of them another pass's position and no kilometre, and nothing says where they are.
ALTER TABLE mountain_pass ADD COLUMN province TEXT;
ALTER TABLE mountain_pass ALTER COLUMN location DROP NOT NULL;
