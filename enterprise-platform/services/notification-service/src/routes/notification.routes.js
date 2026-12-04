import express from 'express';
import { getAll, create } from '../controllers/notification.controller.js';

const router = express.Router();

router.get('/', getAll);
router.post('/', create);

export default router;
