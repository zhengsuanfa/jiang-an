import { readFileSync, writeFileSync } from 'node:fs'
const { vocab, merges } = JSON.parse(readFileSync('models/tokenizer.json')).model
const ranks = new Map(merges.map((v, i) => [v, i]))
// Only the fixed English vocabulary below goes through this tokenizer.
function tokens(text) {
  if (!/^[a-z .]+$/.test(text)) throw Error('non ASCII prompt')
  return [
    49406,
    ...text.match(/[a-z]+|\./g).flatMap((w) => {
      const xs = [...w]
      xs[xs.length - 1] += '</w>'
      for (;;) {
        let rank = Infinity,
          idx = -1
        for (let i = 1; i < xs.length; i++) {
          const r = ranks.get(xs[i - 1] + ' ' + xs[i])
          if (r < rank) {
            idx = i
            rank = r
          }
        }
        if (idx === -1) break
        xs.splice(idx - 1, 2, xs[idx - 1] + xs[idx])
      }
      return xs.map((x) => {
        if (vocab[x] === undefined) throw Error(x)
        return vocab[x]
      })
    }),
    49407,
  ]
}
const prompts = {
  down: 'someone lying collapsed on the ground',
  sit: 'a person seated on a bench',
  bend: 'a person squatting down to tie their shoes',
  tie: 'someone bending forward with hands tying shoelaces near the feet',
  seated: 'a person sitting upright on a seat',
  crouch: 'a person squatting low with bent knees and feet on the ground',
  camera: 'a photographer holding a camera up to their eye',
  prone: 'a person lying flat on their back or side on the floor',
  upright: 'a single pedestrian walking upright in mid stride',
  exercise: 'someone exercising on a yoga mat',
  reclining: 'a person resting on a couch or a bed',
  walk:'people standing or walking outdoors',
  squat:'a person crouching in a squat',
  photoPose:'a photographer crouching down to take a picture',
  perform:'a theatrical stage performance',
  fight: 'people punching and kicking each other in a street fight',
  hug: 'friends hugging each other',
  dance: 'a group dancing on stage',
  play: 'friends playing together',
  fullMask: 'someone wearing a mask covering their entire head and face',
  medical: 'a person wearing a surgical mouth mask and a hat',
  parcel: 'a person carrying a very large cardboard box',
  person: 'people',
  bicycle: 'a bicycle',
  motorcycle: 'a motorcycle',
  car: 'a car',
  bus: 'a bus',
  truck: 'a truck',
  backpack: 'a backpack',
  suitcase: 'a rolling suitcase',
  handbag: 'a handbag',
  knife: 'a knife',
  umbrella: 'an umbrella',
  food: 'a baguette',
  fan: 'a folding hand fan',
  stick: 'a selfie stick',
  dog: 'a dog',
  cat: 'a cat',
  bottle: 'a bottle',
  chair: 'a chair',
  bench: 'a park bench',
  train: 'a train',
  boat: 'a boat',
  sports: 'people playing sports',
  crowd: 'a large crowd of people',
}
const indices = Object.fromEntries(
  Object.entries(prompts).map(([k, p]) => [k, tokens('a photo of ' + p + '.')]),
)
writeFileSync(process.env.TOKENS_FILE || '.runtime/tokens.json', JSON.stringify(indices))
