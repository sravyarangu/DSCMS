import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import purchaseOrderRoutes from './routes/purchaseOrderRoutes.js';
import receiptRoutes from './routes/receiptRoutes.js';
import equipmentRoutes from './routes/equipmentRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import itemIssueRequestRoutes from './routes/itemIssueRequestRoutes.js';
import equipmentIssueRoutes from './routes/equipmentIssueRoutes.js';
import consumableIssueRoutes from './routes/consumableIssueRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import accessRoutes from './routes/accessRoutes.js';
import controlSystemInventoryRoutes from './routes/controlSystemInventoryRoutes.js';
import masterDataRoutes from './routes/masterDataRoutes.js';
import genericMasterRoutes from './routes/genericMasterRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';

const app = express();
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === frontendUrl) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.get('/api/health', (request, response) => response.json({ success: true, data: { status: 'ok' } }));
app.use('/api/auth', authRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/access-control', accessRoutes);
app.use('/api/control-systems/inventory', controlSystemInventoryRoutes);
app.use('/api/master-data', masterDataRoutes);
app.use('/api/generics', genericMasterRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/purchase-orders', purchaseOrderRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/item-issue-requests', itemIssueRequestRoutes);
app.use('/api/equipment-issues', equipmentIssueRoutes);
app.use('/api/consumable-issues', consumableIssueRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
