# #200 HEIC pictures become JPEG
Release: R3 · Requirements: TKT-04, baseline §1l

An iPhone takes its photos as HEIC, which only Safari can show. A HEIC picture attached by staff, sent on the web form or arriving by
email is made a JPEG as it comes in: "photo.heic" is "photo.jpg", with a thumbnail, and its size is the JPEG's. The HEIC isn't kept. The
JPEG has no hidden details, such as where the photo was taken. A HEIC that is broken, or over 50 megapixels, is kept as a file.

The integration tests cover each of the three ways in, a held email, the reply's attachment, a broken, cut-off or too large picture, one
that takes too long, the hidden details, and the web form's 20 MB, which counts the files as they were sent.

**A real HEIC**: on the iPhone, Settings → Camera → Formats is "High Efficiency". An iPhone may turn a photo into a JPEG by itself as it
sends it. Then its name ends in .jpg or .jpeg before ChatNow sees it, and the case shows nothing. To be sure that it is a HEIC, save the
photo to the Files app first (Photos → Share → Save to Files), and choose it from there.

## TC-200-01 — A HEIC picture and a broken one on a new ticket
Type: Playwright
Playwright: a HEIC picture is attached as a JPEG with a thumbnail, and a broken one stays a file

Preconditions: A verified account at qa+r{N}-tc20001@<test mailbox> with workspace name and subdomain qa-r{N}-tc20001. On your computer:
`photo.heic`, from `src/test/` in the repository, and `broken.heic`, the first part of it: in the Terminal, in the folder it is in,
`head -c 5000 photo.heic > broken.heic`. Chrome, not Safari.

Steps:
1. Sign in. Click "New ticket" and fill it in for `tom@example.com` (Customer name Tom Baker), Subject `Broken lid`. Click "Attach
   files" and choose both files. Look at their chips.
2. Click "Create ticket".
3. Click the thumbnail.

Expected: Step 1: "Uploading photo.heic", then "photo.jpg" with its size; "broken.heic" keeps its name, "5 KB". Step 2: the first message
has a thumbnail of the photo, and "broken.heic" as a name and size. Step 3: the picture opens in a new tab, upright: red and green above,
blue and yellow below.

## TC-200-02 — A photo from a real iPhone, by all three ways
Type: Manual only

Preconditions: The Vercel preview. A verified account with workspace name and subdomain qa-r{N}-tc20002, in "UK (London)". An iPhone with a
photo taken upright and one taken on its side, both saved to the Files app as HEIC (above). A computer with Chrome.

Steps:
1. Staff: on the iPhone, sign in to the workspace, open a ticket for an address you can read, tap "Attach files", choose both photos from
   the Files app and send the reply.
2. Web form: on the iPhone, open the workspace's web form, choose both photos from the Files app, send the request, and open the link in
   the email.
3. Email: on the iPhone, in the Files app, share both photos by Mail to the workspace's address in Settings, Email. On a preview that
   gets no real email, open /test-email on the computer instead, and choose a HEIC of under 4 MB there.
4. On the computer, in Chrome, open the three tickets. Click each photo.
5. Open the reply's email from step 1. Save a photo from it and look at its details (on a Mac: Preview → Tools → Show Inspector).

Expected: Steps 1 and 2: each chip on the reply changes from .heic to .jpg; on the web form the names stay .heic until it is sent. Step 4:
every photo has a thumbnail, a name ending in .jpg and a size; each opens the right way up, with the colours it has on the phone.
Step 5: the photos are attached as JPEGs, and their details have no GPS, date taken or camera.

## TC-200-03 — The largest photos
Type: Manual only

Preconditions: The account from TC-200-02, on the Vercel preview. A HEIC of 48 megapixels (an iPhone Pro, or an iPhone 15 or later: Camera
with "HEIF Max"), and five ordinary HEIC photos.

Steps:
1. On an internal note, attach the 48 megapixel photo.
2. On another note, attach the five photos at once, and click "Add note" straight away.

Expected: Step 1: within about 20 seconds the chip says .jpg. Step 2: the note waits for all five, then shows five thumbnails.
