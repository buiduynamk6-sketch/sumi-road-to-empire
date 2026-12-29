export const MENU = [
  { id:'set-sumi', name:'Set SUMI Than Hồng', desc:'Ba chỉ bò, nạc vai, rau cuốn, kim chi, sốt nhà', price:189000, cost:58000, meat:0.32, cook:7 },
  { id:'ba-chi', name:'Ba Chỉ Bò Mỹ', desc:'Cắt tay, nướng than, chấm sốt SUMI', price:129000, cost:41000, meat:0.22, cook:5 },
  { id:'horumon', name:'SUMI Horumon', desc:'Lòng bò ướp sốt cay ngọt kiểu Hàn', price:99000, cost:29000, meat:0.16, cook:6 },
  { id:'ga-cay', name:'Gà Cay Phô Mai', desc:'Đùi gà sốt cay, phủ phô mai kéo sợi', price:119000, cost:34000, meat:0.2, cook:8 },
  { id:'com', name:'Cơm Trộn SUMI', desc:'Cơm nóng, thịt băm, trứng, rau củ, sốt mè', price:79000, cost:21000, meat:0.08, cook:4 },
  { id:'tra', name:'Trà Đào Sả', desc:'Trà đào, sả tươi, ít ngọt', price:35000, cost:8000, meat:0, cook:2 },
];

export const CHARACTERS = {
  nam:{ name:'Nam', role:'Chủ quán tương lai', color:0x274b73, accent:0xd83a26, skin:0xf2c49b, hair:0x17120f, initial:'N' },
  linh:{ name:'Linh', role:'Người đồng hành, giữ sổ sách', color:0xb84a62, accent:0xffd28a, skin:0xf6cfae, hair:0x2a1712, initial:'L', longHair:true },
  son:{ name:'Chú Sơn', role:'Chủ mặt bằng', color:0x5d6650, accent:0xd8c49a, skin:0xe8b98d, hair:0x8b8b84, initial:'S' },
  mai:{ name:'Mai', role:'Nhân viên phục vụ', color:0xe07b2a, accent:0xfff1d6, skin:0xf2c49b, hair:0x241612, initial:'M', longHair:true },
  tuan:{ name:'Tuấn', role:'Bếp chính', color:0xe8e2d4, accent:0xb32318, skin:0xe8b98d, hair:0x17120f, initial:'T', hat:true },
  lan:{ name:'Bà Lan', role:'Mẹ của Nam', color:0x6b4a7d, accent:0xffd28a, skin:0xeec39f, hair:0x5a514c, initial:'B', longHair:true },
  hung:{ name:'Hùng', role:'Bạn thân của Nam', color:0x9a5a24, accent:0x2e4a3a, skin:0xe8b98d, hair:0x17120f, initial:'H', bulky:true },
  thao:{ name:'Chị Thảo', role:'Nhà cung cấp thịt', color:0x2e6b62, accent:0xffcf87, skin:0xf6cfae, hair:0x2a1712, initial:'T', longHair:true },
  dung:{ name:'Anh Dũng', role:'Chủ quán nướng đối thủ', color:0x2b2f3a, accent:0xc9a24d, skin:0xe8b98d, hair:0x111111, initial:'D' },
};

export const QUESTS = [
  { chapter:'Chương 1 · Giấc mơ chưa thành hình', title:'Mặt bằng đầu tiên', text:'Nói chuyện với chú Sơn trước căn nhà cho thuê.' },
  { chapter:'Chương 1 · Giấc mơ chưa thành hình', title:'Kiểm tra mặt bằng', text:'Kiểm tra điện, hệ hút khói và kho lạnh trước khi ký.' },
  { chapter:'Chương 2 · Những viên gạch đầu tiên', title:'Dựng quán SUMI', text:'Gặp Linh ở quầy để chọn gói thi công và thiết bị.' },
  { chapter:'Chương 2 · Những viên gạch đầu tiên', title:'Những người đầu tiên', text:'Nói chuyện với Mai và Tuấn để mời họ vào đội.' },
  { chapter:'Chương 3 · Ngày khai trương', title:'Nhập hàng khai trương', text:'Gặp chị Thảo ở cửa kho để nhận lô thịt đầu tiên.' },
  { chapter:'Chương 3 · Ngày khai trương', title:'Ca tối đầu tiên', text:'Phục vụ khách, giữ bàn không chờ quá lâu và kết ca có lãi.' },
  { chapter:'Chương 3 · Ngày khai trương', title:'Quyết định sau khai trương', text:'Xem báo cáo cuối ca và chọn bước đi tiếp theo.' },
];

export const fmt = n => {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(Math.round(n));
  if (a >= 1e9) return `${sign}${(a/1e9).toFixed(2).replace(/\.?0+$/,'')} tỷ`;
  if (a >= 1e6) return `${sign}${(a/1e6).toFixed(a >= 100e6 ? 0 : 1).replace(/\.0$/,'')} tr`;
  return `${sign}${a.toLocaleString('vi-VN')}đ`;
};
export const fmtFull = n => `${Math.round(n).toLocaleString('vi-VN')}đ`;
