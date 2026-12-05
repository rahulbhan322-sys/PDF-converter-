
import express from "express";
import cors from "cors";
import conversionRoutes from "./routes/conversionRoutes.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({
    status: "OK",
    message: "PDF Converter backend is running",
  });
});

app.use("/api/convert", conversionRoutes);

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
