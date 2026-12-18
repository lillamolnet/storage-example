import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// The SDK reads AWS_ENDPOINT_URL_S3, AWS_REGION, AWS_ACCESS_KEY_ID and
// AWS_SECRET_ACCESS_KEY from the environment by itself. Connecting a bucket
// to an app on lilla molnet sets exactly those, plus BUCKET_NAME. The same
// code works against any S3-compatible storage.
export function createStorage(bucket) {
  const client = new S3Client({});

  return {
    bucket,

    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }),
      );
    },

    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },

    // The bucket is private. The browser gets a link that works for a few
    // minutes, signed with the app's key, and fetches the image directly from
    // the storage.
    async signedUrl(key, expiresIn = 300) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn });
    },

    // Lists at most one object, with the same right the app needs for its
    // work. HeadBucket works on lilla molnet too, but some providers give a
    // key that may only work with objects a 403 for it.
    async check() {
      await client.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }));
    },
  };
}
