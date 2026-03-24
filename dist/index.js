import express from 'express';
import dotenv from 'dotenv';
import rout from "./api/endPoint.js";
dotenv.config();
const app = express();
const port = Number(process.env.PORT) || 3000;
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/', rout);
app.listen(port, () => {
    console.log('corriendo en el puerto: ' + port);
});
export default app;
//# sourceMappingURL=index.js.map