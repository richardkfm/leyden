# Price files

Alpha Vantage does not cover some exchanges (Copenhagen, Madrid, Milan, Paris,
Lisbon, Hong Kong, Seoul). For companies listed there, Leyden can read the share
price from holdings files that iShares publishes for its funds.

1. Open these links in your browser. Each one downloads a CSV file.
   - [iShares Global Clean Energy ETF](https://www.ishares.com/us/products/239738/ishares-global-clean-energy-etf/latest-holdings.csv):
     Vestas, Ørsted, Iberdrola, EDP Renováveis, Goldwind
   - [iShares MSCI ACWI ETF](https://www.ishares.com/us/products/239600/ishares-msci-acwi-etf/latest-holdings.csv):
     BYD, Enel, Prysmian, LG Energy Solution
   - [iShares Core MSCI EAFE ETF](https://www.ishares.com/us/products/244049/ishares-core-msci-eafe-etf/latest-holdings.csv):
     Nexans, NKT
2. Save them in this folder. Any name ending in `.csv` works.
3. Leyden picks them up within a minute, with `MARKET_PROVIDER=alphavantage`.

Do this again every month or so: a price more than 60 days old is not used. The
newest file wins, so you can delete old ones.

Leyden never downloads these files itself, and Git ignores them. BlackRock's
[website terms](https://www.blackrock.com/corporate/compliance/terms-and-conditions)
allow downloads for personal, non-commercial use, but no automated copying and no
republishing. Check the terms yourself before you show these prices to others.
