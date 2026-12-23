import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  postChat,
  postChatStream,
  regenerate,
  postGenerateImage,
} from "../controllers/chatController.js";

const router = Router();

router.post("/", requireAuth, postChat);
router.post("/stream", requireAuth, postChatStream);
router.post("/regenerate", requireAuth, regenerate);
router.post("/image", requireAuth, postGenerateImage);

export default router;
