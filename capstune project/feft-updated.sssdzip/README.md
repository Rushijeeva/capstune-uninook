# UniNook

Campus marketplace for **books and belongings**. Students list items. Admin approves a meetup **date**, **time**, and place. Everything is stored on the server in `data/db.json`.

## Run

```bash
cd campus-mart
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000)

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@uninook.edu` | `admin123` |
| Student | `aisha@student.edu` | `student123` |
| Student | `rohan@student.edu` | `student123` |

Choose **Student** or **Admin** on login so it matches the account. New students can register.

## What works

- Student / admin login, forgot password reset (6-digit code), and student registration (branch and year)
- Profile with hostel, branch, year, and a short bio
- List books, electronics, hostel extras, clothes, and more
- Course code and a negotiable or firm price on each listing
- Optional photo, view count, save / wishlist
- Price offers: buyer bids below the list price, seller accepts or declines
- Item exchange page: propose swaps with your own listings or a custom item, optional cash top-up, accept/decline/cancel
- Accepting an offer updates the price and closes other bids
- Alerts for approvals, rejections, enquiries, offers, and exchanges
- Admin review: approve (with date/time/place) or reject
- Marketplace search, category, sort, and max-price filter
- Buyer enquiry messages to the seller
- Mark sold, delete pending listings
- Data saved in `data/db.json` (survives restart). Existing files gain `saves`, `offers`, `notifications`, `passwordResets`, and `exchanges` on the next start.

## Files

```
server.js          API + static files
data/db.json       created automatically on first run
public/index.html
public/css/style.css
public/js/api.js
public/js/app.js
```
