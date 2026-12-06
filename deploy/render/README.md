# Put Works For You online for free, always on

You do three short sign-ups. About 30 minutes in total, with one wait in the middle. Everything is free.
**If any page asks for a credit card, stop and tell Adrian.** Never paste a password into a chat; it only goes
where this guide says.

You need a GitHub account (the free one you already have is fine). Before you start, ask Adrian to confirm
that the code is on GitHub and to tell you the repository name.

What each service does:

| Service | What it is for |
|---|---|
| TiDB Cloud | Stores the data (users, bookings). |
| Render | Runs the website. |
| UptimeRobot | Visits the site every 5 minutes so it never falls asleep. |

The order matters: **the data is moved first, then the website is created.** That way nobody can sign up on the
new site before your existing test data is in place.

---

## Part 1: The database (TiDB Cloud)

1. Open **tidbcloud.com** and click **Sign in with GitHub**. Approve the request.
2. Click **Create Cluster**. Choose the **Starter** plan (it says Free). Pick the region **Singapore**.
   Name it `worksforyou`. Click **Create**. Wait about a minute.
3. Click **Connect** (top right of the cluster page).
4. Choose **Public** access. Click **Generate Password** **once**. A box appears with **Host**, **Port**, **User**
   and **Password**. Leave this page open: you need those four values next.
   **Never click Generate Password again later**: it replaces the password and the site would stop working.
5. On your PC press the **Windows key + R**, type `%USERPROFILE%\.swa` and press Enter. A folder opens.
6. Open the file **`tidb.env`** in Notepad. (Your team made it for you. If it is missing, tell Adrian.) It has
   four lines. After each `=`, paste the matching value from step 4. Copy with the copy buttons rather than
   retyping.

   ```
   TIDB_HOST=...
   TIDB_PORT=...
   TIDB_USER=...
   TIDB_PASSWORD=...
   ```

   There is no database name to enter: the team creates one called `swa_live`.
7. Save and close. Tell Adrian: **"Database ready."**

## Wait: the team moves your data (about 5 minutes)

Adrian's team prepares the database and copies your existing test data into it from the PC. **Do not start
Part 2 until Adrian says "data moved".**

## Part 2: The website (Render)

1. Open **render.com** and click **Get Started**, then **GitHub**. Approve the request. If Render asks a few
   questions about you or your project first, any answer is fine.
2. When Render asks which repositories it may see, choose **Only select repositories** and pick the Works For
   You repository only. Click **Install**.
3. Click **New +** (top right), then **Blueprint**.
4. Pick the Works For You repository and click **Connect**.
5. Render reads the settings and shows one service. Render asks you for four values: `TIDB_HOST`, `TIDB_PORT`,
   `TIDB_USER`, `TIDB_PASSWORD`. They have the same names as the lines in your `tidb.env` file. Paste each value
   (the part after the `=`). Nothing else needs filling in.
6. Click **Apply** (or **Deploy Blueprint**). The first build takes about 10 minutes. Wait until the status says
   **Live** (green).
7. **Find your real address.** Open the service in Render. Its address is shown at the top of the page and ends
   in `.onrender.com`. Render keeps one address per name across all of its customers, so if the name
   `worksforyou` was already in use, Render quietly adds some letters and numbers to it. **Copy the address from
   that page; do not assume it is `worksforyou.onrender.com`.** Send it to Adrian.
8. Open that address. You should see the Works For You home page. Add `/admin` to the address to get the admin
   login. The admin email and password are in the file `%USERPROFILE%\.swa\staging-admin.txt`.

## Part 3: Keep it awake (UptimeRobot)

Render's free plan puts a site to sleep after 15 minutes without visitors. The first visit afterwards then takes
about a minute to load. This step prevents that.

1. Open **uptimerobot.com** and click **Register for FREE**. Create the account (a free account is enough).
2. Click **+ Add New Monitor**.
3. Set **Monitor Type** to **HTTP(s)**.
4. **Friendly Name**: `Works For You`.
5. **URL**: your real address from Part 2 step 7, followed by `/api/health`. For example
   `https://your-address.onrender.com/api/health`.
6. **Monitoring Interval**: **5 minutes**.
7. Click **Create Monitor**. Within a few minutes it shows **Up**.

## Done

- The site is live and stays awake.
- It is a **test site**: payments show "TEST SITE - DO NOT PAY" and no real emails are sent.
- If anything looks different from this guide, or anything fails, take a screenshot (hide any password) and
  send it to Adrian.
