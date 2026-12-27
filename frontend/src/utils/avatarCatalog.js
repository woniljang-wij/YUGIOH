export const AVATAR_CATALOG = [
  {
    id: 'avatar_chibi_yugi_1',
    name: 'Vua Trò Chơi Tí Hon',
    description: 'Ảnh đại diện Muto Yugi phiên bản Chibi Tinh Nghịch.',
    image: 'assets/images/avatar/chibiyugi1.webp',
    price: 5000
  },
  {
    id: 'avatar_chibi_kaiba_1',
    name: 'Bá Chủ Rồng Trắng',
    description: 'Ảnh đại diện Kaiba Seto phiên bản Chibi Kiêu Hãnh.',
    image: 'assets/images/avatar/chibikaiba1.webp',
    price: 5000
  },
  {
    id: 'avatar_chibi_jonouchi_1',
    name: 'Chiến Binh Rực Lửa',
    description: 'Ảnh đại diện Jonouchi Katsuya phiên bản Chibi Nhiệt Huyết.',
    image: 'assets/images/avatar/chibijonouchi.webp',
    price: 5000
  },
  {
    id: 'avatar_chibi_yugi_2',
    name: 'Pharaoh Ngàn Năm',
    description: 'Ảnh đại diện Muto Yugi phiên bản Chibi Huyền Thoại.',
    image: 'assets/images/avatar/chibiyugi2.webp',
    price: 8000
  },
  {
    id: 'avatar_chibi_kaiba_2',
    name: 'Đế Vương Bạch Long',
    description: 'Ảnh đại diện Kaiba Seto phiên bản Chibi Bá Đạo.',
    image: 'assets/images/avatar/chibikaiba2.webp',
    price: 8000
  },
  {
    id: 'avatar_chibi_jonouchi_2',
    name: 'Hiệp Sĩ Rồng Đỏ',
    description: 'Ảnh đại diện Jonouchi Katsuya phiên bản Chibi Bất Bại.',
    image: 'assets/images/avatar/chibijonouchi2.webp',
    price: 8000
  },
  {
    id: 'avatar_kuriboh_1',
    name: 'Kuriboh Tinh Nghịch',
    description: 'Ảnh đại diện Kuriboh phiên bản Chibi Tinh Nghịch.',
    image: 'assets/images/avatar/chibikuriboh.webp',
    price: 5000
  }
];

export const AVATAR_BY_ID = Object.fromEntries(
  AVATAR_CATALOG.map((entry) => [entry.id, entry])
);

export function resolvePlayerAvatarImage(avatarId, characterImage) {
  if (avatarId && AVATAR_BY_ID[avatarId]) {
    return AVATAR_BY_ID[avatarId].image;
  }
  return characterImage || '';
}
