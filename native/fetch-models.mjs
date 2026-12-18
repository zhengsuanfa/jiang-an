// Manual, opt-in installation only. No automatic network use during build or inference.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const exec = promisify(execFile)
const clip =
  'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/'
const assets = [
  [
    'models/rt.onnx',
    'https://huggingface.co/onnx-community/rtdetr_r18vd/resolve/f2bee7444f4c29003df7e9ef07c4c1c6632eca6f/onnx/model.onnx',
    82572357,
    '11843b02455cc24009aed24d4c40db721b1093be5ccd6bbe7b9c441abb1d0558',
  ],
  [
    'models/clip-vision.onnx',
    clip + 'onnx/vision_model_quantized.onnx',
    89117001,
    '583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299',
  ],
  [
    'models/clip-text.onnx',
    clip + 'onnx/text_model_quantized.onnx',
    64504507,
    '73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a',
  ],
  [
    'models/tokenizer.json',
    clip + 'tokenizer.json',
    2224119,
    'bc1f77d20440541dd073ebae6f6c401087c7d34e',
  ],
  [
    '.runtime/ort.tgz',
    'https://github.com/microsoft/onnxruntime/releases/download/v1.22.0/onnxruntime-osx-arm64-1.22.0.tgz',
    25943843,
    'cab6dcbd77e7ec775390e7b73a8939d45fec3379b017c7cb74f5b204c1a1cc07',
  ],
]
mkdirSync('.runtime', { recursive: true })
const digest = (b, alg = 'sha256') => createHash(alg).update(b).digest('hex')
const hashes = await Promise.all(
  assets.map(async ([file, url, n, ref]) => {
    const tmp = file + '.part',
      found = existsSync(file)
    if (!found)
      await exec('curl', [
        '--proto',
        '=https',
        '--max-time',
        '300',
        '--retry',
        '2',
        '--max-filesize',
        String(n),
        '-fsSL',
        url,
        '-o',
        tmp,
      ])
    const bytes = readFileSync(found ? file : tmp)
    const id =
      ref?.length === 40
        ? digest(Buffer.concat([Buffer.from('blob ' + n + '\x00'), bytes]), 'sha1')
        : digest(bytes)
    if (bytes.length !== n || (ref && ref !== id)) throw Error('checksum mismatch ' + file)
    if (!found) renameSync(tmp, file)
    console.log(file, bytes.length, digest(bytes))
    return digest(bytes) + '  ' + file
  }),
)
writeFileSync('models/v2.sha256', hashes.join('\n') + '\n')
if (!existsSync('.runtime/ort/lib')) {
  const { stdout } = await exec('tar', ['tzf', '.runtime/ort.tgz'])
  if (
    stdout
      .trim()
      .split('\n')
      .some((s) => !s.startsWith('onnxruntime-osx-arm64-1.22.0/') || s.includes('..'))
  )
    throw Error('unrecognized runtime layout')
  mkdirSync('.runtime/ort', { recursive: true })
  await exec('tar', ['xzf', '.runtime/ort.tgz', '--strip-components=1', '-C', '.runtime/ort'])
}
