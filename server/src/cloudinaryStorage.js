const cloudinary = require('cloudinary').v2;

let configured = false;

const getCloudinary = () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const missing = [
    ['CLOUDINARY_CLOUD_NAME', cloudName],
    ['CLOUDINARY_API_KEY', apiKey],
    ['CLOUDINARY_API_SECRET', apiSecret],
  ].filter(([, value]) => !value).map(([name]) => name);

  if (missing.length) {
    throw new Error(`Missing Cloudinary configuration: ${missing.join(', ')}`);
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
};

const getResourceType = (mediaType) => (
  mediaType.startsWith('video/') ? 'video' : 'image'
);

exports.uploadPublicMedia = async ({ publicId, body, contentType }) => {
  const client = getCloudinary();
  const uploaded = await new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream({
      public_id: publicId,
      resource_type: getResourceType(contentType),
      overwrite: false,
      unique_filename: false,
    }, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
    stream.on('error', reject);
    stream.end(body);
  });

  if (!uploaded?.secure_url) {
    throw new Error('Cloudinary returned no secure media URL');
  }
  return uploaded.secure_url;
};

exports.deletePublicMedia = async (publicId, mediaType) => {
  const { result } = await getCloudinary().uploader.destroy(publicId, {
    resource_type: getResourceType(mediaType),
    invalidate: true,
  });
  if (result !== 'ok' && result !== 'not found') {
    throw new Error(`Cloudinary media deletion returned: ${result}`);
  }
};
