import "dotenv/config";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import readline from "node:readline";
import connectDB from "../config/db.js";
import Inspector from "../model/inspector.js";

const ask = (prompt) => {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => terminal.question(prompt, (answer) => {
    terminal.close();
    resolve(answer.trim());
  }));
};

const askSecret = (prompt) => new Promise((resolve, reject) => {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    reject(new Error("Run this command in an interactive terminal so the password can be entered privately."));
    return;
  }

  process.stdout.write(prompt);
  let value = "";
  const onData = (chunk) => {
    for (const character of chunk) {
      const code = character.charCodeAt(0);
      if (code === 3) {
        process.stdin.removeListener("data", onData);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdout.write("\n");
        reject(new Error("Inspector creation cancelled."));
        return;
      }
      if (code === 13 || code === 10) {
        process.stdin.removeListener("data", onData);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdout.write("\n");
        resolve(value);
        return;
      }
      if (code === 8 || code === 127) value = value.slice(0, -1);
      else if (code >= 32) value += character;
    }
  };

  process.stdin.setRawMode(true);
  process.stdin.setEncoding("utf8");
  process.stdin.resume();
  process.stdin.on("data", onData);
});

const run = async () => {
  const name = await ask("Inspector name: ");
  const email = (await ask("Inspector email: ")).toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a name and a valid email address.");
  }

  const password = await askSecret("Password (minimum 12 characters): ");
  const confirmation = await askSecret("Confirm password: ");
  if (password.length < 12) throw new Error("Inspector passwords must be at least 12 characters.");
  if (password !== confirmation) throw new Error("The passwords do not match.");

  await connectDB();
  if (await Inspector.exists({ email })) throw new Error("An inspector account with this email already exists.");
  await Inspector.create({ name, email, password: await bcrypt.hash(password, 12) });
  console.log(`Inspector account created for ${email}.`);
};

run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
