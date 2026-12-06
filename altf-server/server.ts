import "dotenv/config";
import createApp from "./src/app";
import { getFssCatalog } from "./src/services/fssCatalog.service";

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    // 첫 사용자가 기다리지 않도록 금감원 공시 상품을 미리 받아 둡니다. (실패해도 서버는 계속 동작)
    void getFssCatalog().then((catalog) =>
      console.log(`[FSS] 공시 상품 ${catalog.products.length}개 (${catalog.status})`),
    );
  });
}

export default app;
