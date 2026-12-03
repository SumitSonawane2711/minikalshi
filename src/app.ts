import express from "express";
import authRoutes from "./routes/auth.routes";
import cookieParser from "cookie-parser";
import marketRoutes from "./routes/market.routes";
import walletRoutes from "./routes/wallet.routes";
import orderRoutes from "./routes/order.routes";
import fillRoutes from "./routes/fill.routes";
import portfolioRoutes from "./routes/portfolio.routes";


export const app = express();

app.use(express.json());
app.use(cookieParser());


app.get("/", (req, res)=>{
    res.status(200).json({
        message: "Welcome to Mini Kalshi API",
    status: "running",
    })
})

app.use("/api/auth", authRoutes);
app.use("/api/markets", marketRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/fills", fillRoutes);
app.use("/api/portfolio", portfolioRoutes);
