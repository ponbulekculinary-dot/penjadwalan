import { prisma } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
const target = new URL(process.env.DATABASE_URL || "");
const host = target.hostname;
if(target.pathname!=="/frame"||process.env.FRAME_ALLOW_FIXTURE_PROVISION!=="yes")throw Error("Explicit fixture provisioning permission required for /frame only.");
if (!["localhost", "127.0.0.1"].includes(host))
  throw Error("Local fixture provisioning only.");
const password = process.env.FRAME_TEST_PASSWORD;
if (!password || password.length < 12)
  throw Error("Set a private FRAME_TEST_PASSWORD of at least 12 characters");
await prisma.user.updateMany({
  data: { password_hash: hashPassword(password) },
});
await prisma.$disconnect();
console.log("Local isolated fixture accounts provisioned.");
