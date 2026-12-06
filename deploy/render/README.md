# Put Works For You online for free, always on

You do three short sign-ups. About 30 minutes in total. Everything is free. **If any page asks for a credit
card, stop and tell Adrian.** Never paste a password into a chat; it only goes where this guide says.

You need a GitHub account (the free one you already have is fine). Before you start, ask Adrian to confirm
that the code is on GitHub and to tell you the repository name.

When you finish, your site will be at **https://worksforyou.onrender.com**.

What each service does:

| Service | What it is for |
|---|---|
| TiDB Cloud | Stores the data (users, bookings). |
| Render | Runs the website. |
| UptimeRobot | Visits the site every 5 minutes so it never falls asleep. |

---

## Part 1: The database (TiDB Cloud)

1. Open **tidbcloud.com** and click **Sign in with GitHub**. Approve the request.
2. Click **Create Cluster**. Choose the **Starter** plan (it says Free). Pick the region **Singapore**.
   Name it `worksforyou`. Click **Create**. Wait about a minute.
3. Click **Connect** (top right of the cluster page).
4. Choose **Public** access. Click **Generate Password**. A box appears with **Host**, **Port**, **User** and
   **Password**. Leave this page open: you need those four values next.
5. On your PC press the **Windows key + R**, type `%USERPROFILE%\.swa` and press Enter. A folder opens.
6. In that folder, right-click, choose **New → Text Document**, and name it exactly `tidb.env`.
   If Windows keeps adding `.txt`, open **View → Show → File name extensions** in the folder and rename it again.
7. Open that file in Notepad and type these four lines, replacing each `...` with the value from step 4.
   Copy the values with the copy buttons rather than retyping them.

   ```
   TIDB_HOST=...
   TIDB_PORT=...
   TIDB_USER=...
   TIDB_PASSWORD=...
   ```

   There is no database name to enter: the setup creates one called `swa_live` by itself.

8. Save and close. Keep the TiDB page open (or keep the file): you paste the same four values in Part 2.

## Part 2: The website (Render)

1. Open **render.com** and click **Get Started**, then **GitHub**. Approve the request.
2. When Render asks which repositories it may see, choose **Only select repositories** and pick the Works For
   You repository only. Click **Install**.
3. Click **New +** (top right), then **Blueprint**.
4. Pick the Works For You repository and click **Connect**.
5. Render reads the settings and shows one service named **worksforyou**. If it says the name is already
   taken, stop and tell Adrian. He will change it to `worksforyou-test` and your address becomes
   `https://worksforyou-test.onrender.com`.
6. Render asks you for four values: `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`. They have the same
   names as the lines in your `tidb.env` file. Paste each value (the part after the `=`). Nothing else needs
   filling in.
7. Click **Apply** (or **Deploy Blueprint**). The first build takes about 10 minutes. Wait until the status
   says **Live** (green).
8. Tell Adrian: **"Render is Live."** He moves the existing test data across. That is the one step you do not
   do yourself.
9. When he says it is done, open `https://worksforyou.onrender.com`. You should see the Works For You home page.
   Add `/admin` to the address to get the admin login. The admin email and password are in the file
   `%USERPROFILE%\.swa\staging-admin.txt`.

## Part 3: Keep it awake (UptimeRobot)

Render's free plan puts a site to sleep after 15 minutes without visitors. The first visit afterwards then takes
about a minute to load. This step prevents that.

1. Open **uptimerobot.com** and click **Register for FREE**. Create the account (a free account is enough).
2. Click **+ Add New Monitor**.
3. Set **Monitor Type** to **HTTP(s)**.
4. **Friendly Name**: `Works For You`.
5. **URL**: `https://worksforyou.onrender.com/api/health` (use your own address if Adrian changed the name).
6. **Monitoring Interval**: **5 minutes**.
7. Click **Create Monitor**. Within a few minutes it shows **Up**.

## Done

- The site is live and stays awake.
- It is a **test site**: payments show "TEST SITE - DO NOT PAY" and no real emails are sent.
- If anything looks different from this guide, or anything fails, take a screenshot (hide any password) and
  send it to Adrian.
