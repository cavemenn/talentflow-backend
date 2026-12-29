require("dotenv").config();

const express = require("express");
const path = require("path");
const app = express();
app.use(express.json());

const jobsRouter = require("./routes/jobs");
const candidatesRouter = require("./routes/candidates");
const applicationsRouter = require("./routes/applications");
const recommendationsRouter = require("./routes/recommendations");
const conversationsRouter = require("./routes/conversations");
const chatRouter = require("./routes/chat");

app.use("/api/jobs", jobsRouter);
app.use("/api/candidates", candidatesRouter);
app.use("/api/applications", applicationsRouter);
app.use("/api/recommendations", recommendationsRouter);
app.use("/api/conversations", conversationsRouter);
app.use("/chat", chatRouter);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === "23505") return res.status(409).json({ error: "A record with those values already exists." });
  if (error.code === "23503") return res.status(400).json({ error: "A referenced candidate or job does not exist." });
  const status = error.status === 400 ? 400 : 500;
  res.status(status).json({
    error: status === 400 ? error.message : "A database error occurred.",
  });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`App is listening on port ${port}`);
});
