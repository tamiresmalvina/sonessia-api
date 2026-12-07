ALTER TABLE "AmbienteSonoroAudio"
DROP CONSTRAINT "AmbienteSonoroAudio_idAudio_fkey";

ALTER TABLE "AmbienteSonoroAudio"
ADD CONSTRAINT "AmbienteSonoroAudio_idAudio_fkey"
FOREIGN KEY ("idAudio") REFERENCES "Audio"("idAudio")
ON DELETE CASCADE ON UPDATE CASCADE;
