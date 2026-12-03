import { app } from "./app";
import { connectDB } from "./config/database";

const startServer = async () => {
    try {
        await connectDB();
        console.log("Database connection completed");
        const port = Number(process.env.PORT || 3000);

        app.listen(port, () => {
            console.log(`Server running at http://localhost:${port}`);
          });
        }
          catch (error) {
            console.error("Server startup failed:", error);
            process.exit(1);
          }

        };

        startServer();