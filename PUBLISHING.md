# Publishing a video

The rule the site owner set on 26 Dec 2026: **every new video gets a light copy made in the same
job.** A video published without one is a half-done job.

## Steps

1. Publish the full-quality file to the release as usual (`<name>.mp4`).
2. Make the 480p copy from the same source, in the same run:

   ```
   ffmpeg -y -i <name>.mp4 -vf scale=-2:480 -c:v libx264 -preset veryfast -crf 30 \
          -c:a aac -b:a 64k -ac 1 <name>-light.mp4
   ```

   Measured on a 15-minute lecture: about 23 seconds, 17.3 MB down to 9.9 MB (43% smaller).
   A 21-lecture batch came out at 51% of the original size overall.
3. Upload `<name>-light.mp4` to the **same release** as the full file.
4. Write the light URL onto the video's row, as a fragment on `storage_path`, next to the
   other fragment values the player already understands:

   ```
   external:https://…/<name>.mp4?v=2#drive=<drive-id>&light=https%3A%2F%2F…%2F<name>-light.mp4
   ```

   `#light=` is URL-encoded. Nothing else is needed: the lecture player shows «عادي / أخف»
   by itself when that fragment is there, keeps the place in the lecture across the switch,
   and hides the control when it is missing.

## The 21 that are already encoded

On 25-26 Dec 2026 the 21 GitHub-hosted lecture videos were encoded but **not** uploaded, by the
owner's decision. They are on the agent workspace at `/workspace/light/out/<name>-light.mp4`
(sources in `/workspace/light/src`, list in `/workspace/light/vids.txt`). If he ever wants them
online, the steps above are all that is left.
