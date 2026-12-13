const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const carpetaEvidencias = path.join(
  __dirname,
  '..',
  '..',
  'uploads',
  'evidencias'
);

fs.mkdirSync(carpetaEvidencias, {
  recursive: true
});

const extensionesPorMime = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf'
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, carpetaEvidencias);
  },
  filename: (req, file, callback) => {
    const extension = extensionesPorMime[file.mimetype];
    const nombre = `${crypto.randomUUID()}${extension}`;

    callback(null, nombre);
  }
});

const uploadEvidencia = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (req, file, callback) => {
    if (!extensionesPorMime[file.mimetype]) {
      const error = new Error(
        'Solo se permiten imágenes JPG, PNG, WEBP o documentos PDF'
      );
      error.status = 400;
      return callback(error);
    }

    return callback(null, true);
  }
});

module.exports = {
  uploadEvidencia,
  carpetaEvidencias
};

