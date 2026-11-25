const COMPANION_AVATARS = {
  girl: {
    character: 'girl',
    name: 'Rosie',
    avatarSrc: '/images/avatars/girl-companion.png',
    poses: {
      idle: '/images/avatars/girl-idle.png',
      wave: '/images/avatars/girl-idle.png',
      kiss: '/images/avatars/girl-kiss.png',
      jump: '/images/avatars/girl-jump.png',
      dance: '/images/avatars/girl-jump.png',
      clapping: '/images/avatars/girl-jump.png',
      point: '/images/avatars/girl-thumbsup.png',
      thumbs_up: '/images/avatars/girl-thumbsup.png',
      gentle: '/images/avatars/girl-gentle.png',
      pleading: '/images/avatars/girl-proof.png',
      celebrate: '/images/avatars/girl-jump.png',
    },
  },
  boy: {
    character: 'boy',
    name: 'Leo',
    avatarSrc: '/images/avatars/boy-companion.png',
    poses: {
      idle: '/images/avatars/boy-idle.png',
      wave: '/images/avatars/boy-wave.png',
      kiss: '/images/avatars/boy-kiss.png',
      jump: '/images/avatars/boy-jump.png',
      dance: '/images/avatars/boy-jump.png',
      clapping: '/images/avatars/boy-jump.png',
      point: '/images/avatars/boy-point.png',
      thumbs_up: '/images/avatars/boy-point.png',
      gentle: '/images/avatars/boy-idle.png',
      pleading: '/images/avatars/boy-proof.png',
      celebrate: '/images/avatars/boy-jump.png',
    },
  },
};

function getCompanionAvatar(user) {
  if (!user) return COMPANION_AVATARS.girl;
  if (user.avatarPreference === 'boy') return COMPANION_AVATARS.boy;
  if (user.avatarPreference === 'girl') return COMPANION_AVATARS.girl;
  const g = (user.gender || '').toLowerCase().trim();
  if (g === 'male' || g === 'boy' || g === 'man') return COMPANION_AVATARS.boy;
  if (g === 'female' || g === 'girl' || g === 'woman') return COMPANION_AVATARS.girl;
  return COMPANION_AVATARS.girl;
}

function getCharacterPoseUrl(character, action) {
  const companion = COMPANION_AVATARS[character] || COMPANION_AVATARS.girl;
  return companion.poses[action] || companion.avatarSrc;
}

module.exports = { COMPANION_AVATARS, getCompanionAvatar, getCharacterPoseUrl };
