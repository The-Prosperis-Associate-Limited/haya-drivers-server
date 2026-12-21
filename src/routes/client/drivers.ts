import { Router } from "express";
import { ClientDriverController } from "../../controllers/client/client.driver.controller";
import { ClientSearchAlertsController } from "../../controllers/client/client.searchAlerts.controller";

const driversRouter = Router();
const drivers = new ClientDriverController();
const alerts = new ClientSearchAlertsController();

driversRouter.get("/", drivers.search);
driversRouter.get("/facets", drivers.facets);
driversRouter.get("/alerts", alerts.list);
driversRouter.post("/alerts", alerts.create);
driversRouter.delete("/alerts/:id", alerts.remove);
driversRouter.get("/:id", drivers.get);
driversRouter.get("/:id/reviews", drivers.reviews);

export { driversRouter };
