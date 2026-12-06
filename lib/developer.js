import { currentUser, query } from './server';
import { S3Client, HeadObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

export const MAX_APK = 1000000000;
export const APK_TYPE = 'application/vnd.android.package-archive';

export async function developerUser() {
  const user = await currentUser();
  if (!user) return null;
  const rows = await query('SELECT role FROM mokra_developers WHERE account_id=$1', [user.id]);
  return rows[0] ? { ...user, role: rows[0].role } : null;
}

export function storageReady() {
  return Boolean(process.env.MOKRA_APK_BUCKET && process.env.AWS_REGION && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
}

function storage() {
  if (!storageReady()) throw new Error('APK storage is not configured');
  return { client: new S3Client({ region: process.env.AWS_REGION }), Bucket: process.env.MOKRA_APK_BUCKET };
}

export function validBuild(b) {
  return typeof b.version === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,63}$/.test(b.version)
    && typeof b.filename === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9 ._()+-]{0,175}\.apk$/i.test(b.filename)
    && Number.isSafeInteger(b.bytes) && b.bytes > 0 && b.bytes <= MAX_APK
    && typeof b.notes === 'string' && b.notes.length <= 4000;
}

export async function uploadTicket(id, bytes) {
  const { client, Bucket } = storage();
  return createPresignedPost(client, {
    Bucket, Key: 'staging/' + id + '.apk', Expires: 3600,
    Fields: { 'Content-Type': APK_TYPE },
    Conditions: [['content-length-range', bytes, bytes], ['eq', '$Content-Type', APK_TYPE]]
  });
}

export async function finishUpload(build) {
  const { client, Bucket } = storage();
  const source = 'staging/' + build.id + '.apk';
  const head = await client.send(new HeadObjectCommand({ Bucket, Key: source }));
  if (Number(head.ContentLength) !== Number(build.bytes) || head.ContentType !== APK_TYPE || !head.ETag) throw new Error('Uploaded file does not match the release');
  const prefix = await client.send(new GetObjectCommand({ Bucket, Key: source, Range: 'bytes=0-3', IfMatch: head.ETag }));
  const magic = await prefix.Body.transformToByteArray();
  if (magic.length !== 4 || magic[0] !== 80 || magic[1] !== 75 || magic[2] !== 3 || magic[3] !== 4) throw new Error('File is not an APK archive');
  const key = 'releases/' + randomUUID() + '.apk';
  await client.send(new CopyObjectCommand({ Bucket, Key: key, CopySource: Bucket + '/' + source, CopySourceIfMatch: head.ETag, MetadataDirective: 'REPLACE', ContentType: APK_TYPE }));
  const rows = await query('UPDATE mokra_apk_builds SET object_key=$1,published_at=now() WHERE id=$2 AND uploader_id=$3 AND published_at IS NULL AND EXISTS (SELECT 1 FROM mokra_developers WHERE account_id=$3) RETURNING id', [key,build.id,build.uploader_id]);
  if (!rows.length) {
    await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    throw new Error('Release already published or access revoked');
  }
  await client.send(new DeleteObjectCommand({ Bucket, Key: source })).catch(() => {});
}

export async function downloadTicket(build) {
  const { client, Bucket } = storage();
  return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: build.object_key, ResponseContentDisposition: 'attachment; filename="' + build.filename + '"', ResponseCacheControl: 'private, no-store' }), { expiresIn: 60 });
}
