// Shared vocabulary for #09: the browser ranks with it, and the server checks the
// SAIG text model's JSON against it. Only labels the local detectors and CLIP
// can verify are allowed; anything else stays in free English CLIP prompts.
export const cameras = ['街口', '咖啡店', '砖墙', '江边']

// Colours SAIG may bind to a target. CLIP checks them on the local crops.
export const colors = {
  red: '红',
  orange: '橙',
  yellow: '黄',
  green: '绿',
  blue: '蓝',
  purple: '紫',
  pink: '粉',
  brown: '棕',
  white: '白',
  black: '黑',
  gray: '灰',
}

// Objects: detector label (COCO names used by RT-DETR / YOLO) and the English
// phrase CLIP compares with the whole image when the detector misses it.
export const objects = {
  person: ['行人、人员、游客', 'a person'],
  crowd: ['人群', 'a large crowd of people'],
  backpack: ['双肩包、背包', 'a backpack'],
  suitcase: ['拉杆箱、行李箱', 'a rolling suitcase'],
  handbag: ['手提包、挎包', 'a handbag'],
  umbrella: ['雨伞', 'an umbrella'],
  car: ['汽车、轿车', 'a car'],
  bus: ['公交车、大巴', 'a bus'],
  truck: ['货车、卡车', 'a truck'],
  bicycle: ['自行车、电动车、非机动车', 'a bicycle'],
  motorcycle: ['摩托车', 'a motorcycle'],
  dog: ['狗', 'a dog'],
  cat: ['猫', 'a cat'],
  bench: ['长椅', 'a park bench'],
  chair: ['椅子', 'a chair'],
  bottle: ['瓶子', 'a bottle'],
  boat: ['船', 'a boat'],
  train: ['火车', 'a train'],
  knife: ['刀具', 'a knife'],
  box: ['纸箱、包裹', 'a cardboard box'],
  mask: ['面具', 'someone wearing a mask covering their entire head and face'],
}

// Attribute targets: which local crops CLIP checks, and the default English noun.
export const targets = {
  upper: { label: 'person', noun: 'jacket', worn: true, zh: '上衣、外套' },
  lower: { label: 'person', noun: 'pants', worn: true, zh: '裤子、裙子' },
  hat: { label: 'person', noun: 'hat', worn: true, zh: '帽子' },
  backpack: { label: 'backpack', noun: 'backpack', zh: '双肩包、背包' },
  suitcase: { label: 'suitcase', noun: 'suitcase', zh: '拉杆箱、行李箱' },
  handbag: { label: 'handbag', noun: 'handbag', zh: '手提包' },
  umbrella: { label: 'umbrella', noun: 'umbrella', zh: '雨伞' },
  car: { label: 'car', noun: 'car', zh: '汽车' },
  bus: { label: 'bus', noun: 'bus', zh: '公交车' },
  truck: { label: 'truck', noun: 'truck', zh: '货车' },
  bicycle: { label: 'bicycle', noun: 'bicycle', zh: '自行车' },
  motorcycle: { label: 'motorcycle', noun: 'motorcycle', zh: '摩托车' },
}

// English prompts for the CLIP colour check of one attribute, one per colour.
export function colorPrompt(target, noun, color) {
  const t = targets[target]
  return t.worn ? 'a person wearing a ' + color + ' ' + noun : 'a ' + color + ' ' + noun
}
