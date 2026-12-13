import { writeFileSync } from "node:fs";
import { requestSchemas } from "../src/lib/integrations/request-schemas";

const data = requestSchemas();
writeFileSync("src/lib/integrations/request-schemas.json", JSON.stringify(data, null, 2) + "\n");
console.log(Object.keys(data).length, "OpenAPI request and component schemas updated.");
