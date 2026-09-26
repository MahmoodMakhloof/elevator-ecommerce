import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateTopupDto, SubmitReceiptDto } from "./wallet.dto";

const errorsOf = async (cls: any, body: object) =>
  (await validate(plainToInstance(cls, body))).map((e) => e.property);

describe("wallet DTOs", () => {
  describe("CreateTopupDto.amount", () => {
    it("accepts a normal amount with up to 2 decimals", async () => {
      expect(await errorsOf(CreateTopupDto, { amount: 1500.5 })).toEqual([]);
    });
    it("rejects amounts above the cap", async () => {
      expect(await errorsOf(CreateTopupDto, { amount: 1_000_001 })).toContain("amount");
    });
    it("rejects more than 2 decimal places", async () => {
      expect(await errorsOf(CreateTopupDto, { amount: 10.001 })).toContain("amount");
    });
  });

  describe("SubmitReceiptDto.proofImageUrl", () => {
    it("accepts a receipt produced by /upload/receipt", async () => {
      for (const url of [
        "https://api.montralift.com/api/v1/files/receipts/1752900000000-a1b2c3.png",
        "/api/v1/files/receipts/1752900000000-a1b2c3.jpg",
      ]) {
        expect(await errorsOf(SubmitReceiptDto, { proofImageUrl: url })).toEqual([]);
      }
    });
    it("rejects arbitrary or public URLs", async () => {
      for (const url of [
        "https://evil.example/receipt.png",
        "https://api.montralift.com/uploads/1752900000000-a1b2c3.png",
        "https://api.montralift.com/api/v1/files/receipts/../x.png",
        "javascript:alert(1)",
        "https://api.montralift.com/api/v1/files/receipts/1-a.png?x=1",
      ]) {
        expect(await errorsOf(SubmitReceiptDto, { proofImageUrl: url })).toContain("proofImageUrl");
      }
    });
  });
});
