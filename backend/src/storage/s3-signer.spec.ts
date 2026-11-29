import { EMPTY_SHA256, payloadHash, presignUrl, signRequest } from "./s3-signer";

/** The worked examples from AWS's "Signature Version 4 for Amazon S3" documentation. */
describe("SigV4 signer (AWS documentation vectors)", () => {
  const creds = {
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    region: "us-east-1",
  };
  const now = new Date("2013-05-24T00:00:00Z");

  it("GET object with a Range header", () => {
    const h = signRequest({
      method: "GET",
      url: "https://examplebucket.s3.amazonaws.com/test.txt",
      headers: { Range: "bytes=0-9" },
      payloadHash: EMPTY_SHA256,
      creds,
      now,
    });
    expect(h.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, " +
        "SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, " +
        "Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
    );
  });

  it("PUT object with an encoded key and a signed body", () => {
    const h = signRequest({
      method: "PUT",
      url: "https://examplebucket.s3.amazonaws.com/test$file.text",
      headers: { Date: "Fri, 24 May 2013 00:00:00 GMT", "x-amz-storage-class": "REDUCED_REDUNDANCY" },
      payloadHash: payloadHash("Welcome to Amazon S3."),
      creds,
      now,
    });
    expect(h.authorization).toMatch(/Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd$/);
  });

  it("presigned GET URL", () => {
    const url = presignUrl({ url: "https://examplebucket.s3.amazonaws.com/test.txt", expiresSeconds: 86400, creds, now });
    expect(url).toMatch(/X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
    expect(url).toContain("X-Amz-Expires=86400");
  });
});
