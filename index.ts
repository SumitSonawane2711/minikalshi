import express from "express";

const app = express();

app.post("/signup", (req, res) => {
  console.log("POST /signup called");

  res.status(411).json({
    message: "Signup endpoint reached"
  });
});

app.get("/", (req, res) => {
  res.send("Welcome to my server!");
});

app.listen(3000, () => {
  console.log("Server running on port 3000");
});