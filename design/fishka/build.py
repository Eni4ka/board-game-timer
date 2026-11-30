import json
T=[]
def th(**k): T.append(k)
th(id="classic",name="Классика",description="Нейтральные чёткие цвета, как раньше: всё читается с первого взгляда",
 personas=["Клуб и турнир","Стратег"],
 players=["#4FC3F7","#F06292","#81C784","#FFD54F","#BA68C8","#FF8A65"],
 light=dict(bg="#F4F5F7",surface="#FFFFFF",surface2="#E9ECF1",text="#111827",text2="#4B5563",border="#6B7280",primary="#1D4ED8",onPrimary="#FFFFFF",success="#15803D",onSuccess="#FFFFFF",danger="#B91C1C",dangerText="#B91C1C",warnText="#92400E",focus="#1D4ED8",paneRing="#111827",alarm="#D50000",overlay="rgba(17, 24, 39, 0.45)",adjustBg="#111827",adjustText="#FFFFFF",adjustBorder="#FFFFFF",timeUpBg="#B71C1C",timeUpText="#FFFFFF",warnTime="#6A0000"),
 dark=dict(bg="#0F1115",surface="#1A1D24",surface2="#252A33",text="#F3F4F6",text2="#A7B0BE",border="#6B7585",primary="#2563EB",onPrimary="#FFFFFF",success="#15803D",onSuccess="#FFFFFF",danger="#DC2626",dangerText="#F87171",warnText="#FBBF24",focus="#60A5FA",paneRing="#FFFFFF",alarm="#FF1744",overlay="rgba(0, 0, 0, 0.7)",adjustBg="#111827",adjustText="#FFFFFF",adjustBorder="#FFFFFF",timeUpBg="#B71C1C",timeUpText="#FFFFFF",warnTime="#6A0000"))
th(id="warm-evening",name="Тёплый вечер",description="Мягкие тёплые тона и добрые яркие цвета — для игры с детьми",
 personas=["Семейный вечер"],
 players=["#62C4F5","#F2789F","#6CD4A0","#F7C948","#C58BD9","#FF9A57"],
 light=dict(bg="#FBF6EE",surface="#FFFDF8",surface2="#F3EADB",text="#2B2118",text2="#6B5A48",border="#9A8570",primary="#C2410C",onPrimary="#FFFFFF",success="#2F7D32",onSuccess="#FFFFFF",danger="#B4443A",dangerText="#A63A2E",warnText="#8A5300",focus="#C2410C",paneRing="#2B2118",alarm="#E8590C",overlay="rgba(43, 33, 24, 0.45)",adjustBg="#3A2C20",adjustText="#FFF8EE",adjustBorder="#FFF8EE",timeUpBg="#9C4221",timeUpText="#FFFFFF",warnTime="#4A1D00"),
 dark=dict(bg="#1B1612",surface="#26201A",surface2="#342B23",text="#F7EFE4",text2="#C2B3A1",border="#8A7A68",primary="#F08C4A",onPrimary="#1B1612",success="#6CC070",onSuccess="#13210F",danger="#E0664F",dangerText="#F59A85",warnText="#F5C26B",focus="#F5B37A",paneRing="#FFF3E3",alarm="#FF8A3D",overlay="rgba(0, 0, 0, 0.65)",adjustBg="#3A2C20",adjustText="#FFF8EE",adjustBorder="#FFF8EE",timeUpBg="#9C4221",timeUpText="#FFFFFF",warnTime="#4A1D00"))
th(id="neon",name="Неон",description="Сочный неон на тёмном — для вечеринок и быстрых партий",
 personas=["Компания друзей"],
 players=["#00E5FF","#FF4FD8","#3DFF8F","#FFE14D","#A78BFA","#FF8A3D"],
 light=dict(bg="#FBF7FF",surface="#FFFFFF",surface2="#F0E8FC",text="#1A0B2E",text2="#5B4A78",border="#8B78AD",primary="#C8006E",onPrimary="#FFFFFF",success="#007A4D",onSuccess="#FFFFFF",danger="#D1123F",dangerText="#B80F37",warnText="#8A5A00",focus="#7C3AED",paneRing="#1A0B2E",alarm="#FF007A",overlay="rgba(26, 11, 46, 0.5)",adjustBg="#1A0B2E",adjustText="#FFFFFF",adjustBorder="#FFFFFF",timeUpBg="#C8006E",timeUpText="#FFFFFF",warnTime="#3D0024"),
 dark=dict(bg="#0B0614",surface="#160D26",surface2="#22163A",text="#F5F0FF",text2="#B9A8DA",border="#7A62A8",primary="#FF2E93",onPrimary="#14001F",success="#2EF2A0",onSuccess="#002414",danger="#FF3B5C",dangerText="#FF6B85",warnText="#FFE14D",focus="#00E5FF",paneRing="#FFFFFF",alarm="#FF1FD1",overlay="rgba(5, 0, 15, 0.75)",adjustBg="#0B0614",adjustText="#FFFFFF",adjustBorder="#00E5FF",timeUpBg="#D6005F",timeUpText="#FFFFFF",warnTime="#3D0024"))
th(id="dungeon",name="Подземелье",description="Пергамент, свечи и тусклое золото — для НРИ и атмосферных игр",
 personas=["Ролевик"],
 players=["#D9774B","#86BDE3","#93B06A","#D6B25E","#B48AC8","#CF8497"],
 light=dict(bg="#F2E8D5",surface="#FBF5E8",surface2="#E8DCC3",text="#2A1F14",text2="#5E4D38",border="#8C7658",primary="#7A5A1E",onPrimary="#FFFFFF",success="#3F6B2E",onSuccess="#FFFFFF",danger="#8E2A22",dangerText="#8E2A22",warnText="#7A4E00",focus="#7A5A1E",paneRing="#2A1F14",alarm="#A8321F",overlay="rgba(42, 31, 20, 0.55)",adjustBg="#2A1F14",adjustText="#FBF5E8",adjustBorder="#FBF5E8",timeUpBg="#7A1F1A",timeUpText="#FBF5E8",warnTime="#3A0A05"),
 dark=dict(bg="#120E0A",surface="#1E1812",surface2="#2A2219",text="#EFE4CF",text2="#B8A68A",border="#7D6A50",primary="#C9A24A",onPrimary="#1A1208",success="#6E9E55",onSuccess="#0F1A0A",danger="#9E2B25",dangerText="#E08A6E",warnText="#E0B656",focus="#E0B656",paneRing="#EFE4CF",alarm="#C2402F",overlay="rgba(0, 0, 0, 0.75)",adjustBg="#1A140E",adjustText="#F3E9D2",adjustBorder="#C9A24A",timeUpBg="#7A1F1A",timeUpText="#F3E9D2",warnTime="#3A0A05"))
KEYS="bg surface surface2 text text2 border primary onPrimary success onSuccess danger dangerText warnText focus paneRing alarm overlay adjustBg adjustText adjustBorder timeUpBg timeUpText warnTime".split()
for t in T:
  for m in("light","dark"): assert list(t[m])==KEYS,(t["id"],m)
kit=dict(kitName="Фишка",kitNameLatin="Fishka",kitTagline="Цвета для любого стола",default="classic",themes=[{k:t[k] for k in["id","name","description","personas","players","light","dark"]} for t in T])
json.dump(kit,open("kits.json","w"),ensure_ascii=False,indent=2)
