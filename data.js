/* Библиотека упражнений и готовые шаблоны. Все тексты свои.
   Строка: [id, название ru, название en, мышца, оборудование, подсказка ru, подсказка en, флаги]
   флаги: bw = свой вес, tm = повторы считаются секундами */
(function (root) {
  var X = [
    // ГРУДЬ
    ['bench_press', 'Жим штанги лёжа', 'Barbell bench press', 'chest', 'barbell', 'Лопатки сведены, ступни в пол. Опускай гриф к низу груди и жми вверх.', 'Shoulder blades pinched, feet planted. Lower the bar to the lower chest and press up.'],
    ['incline_bench', 'Жим штанги на наклонной скамье', 'Incline barbell press', 'chest', 'barbell', 'Скамья 30 градусов. Гриф идёт к верху груди, локти не разводи в стороны.', 'Bench at 30 degrees. Bar goes to the upper chest, keep elbows tucked.'],
    ['decline_bench', 'Жим штанги головой вниз', 'Decline barbell press', 'chest', 'barbell', 'Зафиксируй ноги. Гриф касается нижней части груди, плечи не поднимай.', 'Lock your legs in. Touch the lower chest, keep shoulders down.'],
    ['smith_bench', 'Жим лёжа в тренажёре Смита', 'Smith machine bench press', 'chest', 'machine', 'Поставь скамью так, чтобы гриф шёл к нижней части груди.', 'Place the bench so the bar lands on the lower chest.'],
    ['db_bench', 'Жим гантелей лёжа', 'Dumbbell bench press', 'chest', 'dumbbell', 'Гантели опускай до растяжения груди, вверху не бей их друг о друга.', 'Lower until you feel a chest stretch; do not clank the weights at the top.'],
    ['db_incline', 'Жим гантелей на наклонной скамье', 'Incline dumbbell press', 'chest', 'dumbbell', 'Скамья 30 градусов, предплечья вертикально, плавный ход вниз.', 'Bench at 30 degrees, forearms vertical, slow way down.'],
    ['db_fly', 'Разводка гантелей лёжа', 'Dumbbell fly', 'chest', 'dumbbell', 'Руки чуть согнуты и так остаются. Веди дугой, как будто обнимаешь бочку.', 'Keep a soft bend in the elbows. Arc the weights as if hugging a barrel.'],
    ['incline_fly', 'Разводка гантелей на наклонной', 'Incline dumbbell fly', 'chest', 'dumbbell', 'Лёгкий вес, растяжение внизу, наверху своди гантели на уровне глаз.', 'Light weight, stretch at the bottom, bring them together over the eyes.'],
    ['cable_crossover', 'Сведение рук в кроссовере', 'Cable crossover', 'chest', 'cable', 'Корпус слегка наклонён, руки сводятся перед грудью по дуге.', 'Slight forward lean, arms sweep together in front of the chest.'],
    ['low_cable_fly', 'Сведение рук на блоках снизу вверх', 'Low-to-high cable fly', 'chest', 'cable', 'Блоки внизу, тяни руки вверх к лицу, акцент на верх груди.', 'Cables low, sweep up toward the face to hit the upper chest.'],
    ['pec_deck', 'Бабочка (сведение рук в тренажёре)', 'Pec deck', 'chest', 'machine', 'Спина прижата, локти на уровне груди, в конце держи секунду.', 'Back against the pad, elbows at chest height, hold a second at the end.'],
    ['chest_press_m', 'Жим от груди в тренажёре', 'Machine chest press', 'chest', 'machine', 'Сиденье так, чтобы рукояти были на уровне середины груди.', 'Set the seat so handles sit at mid-chest.'],
    ['pushup', 'Отжимания от пола', 'Push-up', 'chest', 'bodyweight', 'Тело прямой доской, локти под 45 градусов, грудь к полу.', 'Body in a straight plank, elbows at 45 degrees, chest to floor.', 'bw'],
    ['dips_chest', 'Отжимания на брусьях (грудь)', 'Chest dips', 'chest', 'bodyweight', 'Корпус наклони вперёд, опускайся до растяжения груди.', 'Lean forward and lower until the chest stretches.', 'bw'],
    ['plate_press', 'Жим блина ладонями перед грудью', 'Plate squeeze press', 'chest', 'other', 'Сжимай блин ладонями и выжимай вперёд, не разжимая рук.', 'Squeeze the plate between palms and press forward.'],
    // СПИНА
    ['deadlift', 'Становая тяга', 'Deadlift', 'back', 'barbell', 'Гриф у голеней, спина ровная, толкай пол ногами, в конце выпрямись.', 'Bar over shins, flat back, push the floor away, finish tall.'],
    ['rack_pull', 'Тяга с плинтов', 'Rack pull', 'back', 'barbell', 'Гриф на уровне колен. Держи спину ровной и своди лопатки вверху.', 'Bar at knee height. Flat back, squeeze shoulder blades at the top.'],
    ['pullup', 'Подтягивания широким хватом', 'Wide-grip pull-up', 'back', 'bodyweight', 'Тяни локти вниз к рёбрам, подбородок выше перекладины.', 'Drive elbows down to the ribs, chin over the bar.', 'bw'],
    ['chinup', 'Подтягивания обратным хватом', 'Chin-up', 'back', 'bodyweight', 'Ладони к себе, плечи вниз, вверху касайся перекладины грудью.', 'Palms facing you, shoulders down, aim the chest at the bar.', 'bw'],
    ['lat_pulldown', 'Тяга верхнего блока к груди', 'Lat pulldown', 'back', 'cable', 'Чуть откинься, тяни гриф к верху груди, локти вниз.', 'Lean back slightly, pull the bar to the upper chest, elbows down.'],
    ['close_pulldown', 'Тяга верхнего блока узким хватом', 'Close-grip pulldown', 'back', 'cable', 'Нейтральная рукоять, тяни к груди и своди лопатки.', 'Neutral handle, pull to the chest and squeeze the shoulder blades.'],
    ['bent_row', 'Тяга штанги в наклоне', 'Bent-over barbell row', 'back', 'barbell', 'Корпус почти параллельно полу, гриф к низу живота.', 'Torso near parallel, bar to the lower belly.'],
    ['pendlay', 'Тяга штанги с пола (Пендли)', 'Pendlay row', 'back', 'barbell', 'Каждое повторение с пола, корпус неподвижен, тяга резкая.', 'Each rep from the floor, torso still, pull explosively.'],
    ['db_row', 'Тяга гантели одной рукой', 'One-arm dumbbell row', 'back', 'dumbbell', 'Упор рукой в скамью, тяни локоть к бедру, без рывков корпусом.', 'Brace on a bench, drive the elbow to the hip, no body swing.'],
    ['cs_row', 'Тяга гантелей лёжа грудью на скамье', 'Chest-supported dumbbell row', 'back', 'dumbbell', 'Грудь на наклонной скамье, тяни локти назад и сжимай спину.', 'Chest on an incline bench, pull elbows back and squeeze.'],
    ['seated_row', 'Тяга нижнего блока сидя', 'Seated cable row', 'back', 'cable', 'Спина ровная, тяни рукоять к животу, корпус не раскачивай.', 'Flat back, pull the handle to the belly, do not rock.'],
    ['tbar_row', 'Тяга Т-грифа', 'T-bar row', 'back', 'barbell', 'Колени мягкие, спина ровная, тяни к низу груди.', 'Soft knees, flat back, pull toward the lower chest.'],
    ['machine_row', 'Тяга в рычажном тренажёре', 'Machine row', 'back', 'machine', 'Грудь прижата к упору, тяни локти назад, пауза в конце.', 'Chest on the pad, pull elbows back, pause at the end.'],
    ['straight_arm_pd', 'Пуловер на блоке прямыми руками', 'Straight-arm pulldown', 'back', 'cable', 'Руки почти прямые, веди рукоять дугой к бёдрам.', 'Arms nearly straight, sweep the bar in an arc to the thighs.'],
    ['db_pullover', 'Пуловер с гантелью', 'Dumbbell pullover', 'back', 'dumbbell', 'Гантель двумя руками за голову до растяжения, обратно по дуге.', 'Lower the dumbbell behind the head for a stretch, return in an arc.'],
    ['hyperext', 'Гиперэкстензия', 'Back extension', 'back', 'bodyweight', 'Опускайся ровной спиной, поднимайся до прямой линии, не прогибайся.', 'Hinge with a flat back, rise to a straight line, do not overarch.', 'bw'],
    ['inverted_row', 'Австралийские подтягивания', 'Inverted row', 'back', 'bodyweight', 'Тело ровное под низким грифом, тяни грудь к грифу.', 'Straight body under a low bar, pull the chest to the bar.', 'bw'],
    ['shrug_bb', 'Шраги со штангой', 'Barbell shrug', 'back', 'barbell', 'Плечи тянем вверх к ушам, без вращений, пауза вверху.', 'Lift shoulders straight to the ears, no rolling, pause at the top.'],
    ['shrug_db', 'Шраги с гантелями', 'Dumbbell shrug', 'back', 'dumbbell', 'Руки вдоль тела, поднимай плечи вертикально.', 'Arms by your sides, lift shoulders straight up.'],
    // ПЛЕЧИ
    ['ohp', 'Жим штанги стоя', 'Overhead press', 'shoulders', 'barbell', 'Ягодицы и пресс напряжены, гриф вверх по прямой, голову убери вперёд.', 'Glutes and abs tight, bar straight up, move the head through.'],
    ['seated_db_press', 'Жим гантелей сидя', 'Seated dumbbell press', 'shoulders', 'dumbbell', 'Спинка почти вертикальна, гантели выжимай над плечами.', 'Back support nearly upright, press directly above the shoulders.'],
    ['arnold', 'Жим Арнольда', 'Arnold press', 'shoulders', 'dumbbell', 'Начни ладонями к себе и разворачивай их по ходу вверх.', 'Start palms facing you and rotate them as you press.'],
    ['machine_shoulder', 'Жим в тренажёре на плечи', 'Machine shoulder press', 'shoulders', 'machine', 'Рукояти на уровне плеч, жми вверх без разгибания поясницы.', 'Handles at shoulder height, press up without arching.'],
    ['push_press', 'Швунг жимовой', 'Push press', 'shoulders', 'barbell', 'Небольшой подсед ногами, резкий толчок и дожим руками.', 'Small dip with the legs, drive up and finish with the arms.'],
    ['lat_raise', 'Махи гантелями в стороны', 'Dumbbell lateral raise', 'shoulders', 'dumbbell', 'Локти чуть согнуты, поднимай до уровня плеч, мизинец выше.', 'Soft elbows, lift to shoulder height, pinky slightly higher.'],
    ['cable_lat_raise', 'Отведение руки в сторону на блоке', 'Cable lateral raise', 'shoulders', 'cable', 'Блок снизу, тяни рукоять в сторону, без раскачки корпуса.', 'Low cable, lift out to the side, no body swing.'],
    ['front_raise', 'Подъём гантелей перед собой', 'Dumbbell front raise', 'shoulders', 'dumbbell', 'Поднимай до уровня глаз, спину не отклоняй.', 'Raise to eye level, do not lean back.'],
    ['plate_raise', 'Подъём блина перед собой', 'Plate front raise', 'shoulders', 'other', 'Блин за края, подъём до уровня глаз, спуск медленно.', 'Hold the plate by the edges, lift to eye level, lower slowly.'],
    ['rear_fly', 'Разводка гантелей в наклоне', 'Bent-over rear delt fly', 'shoulders', 'dumbbell', 'Корпус параллельно полу, разводи локти в стороны, не тяни трапецией.', 'Torso near parallel, sweep elbows out, do not shrug.'],
    ['reverse_pec_deck', 'Обратная бабочка', 'Reverse pec deck', 'shoulders', 'machine', 'Грудь на упор, разводи руки назад на уровне плеч.', 'Chest on pad, open the arms back at shoulder height.'],
    ['face_pull', 'Тяга каната к лицу', 'Face pull', 'shoulders', 'cable', 'Блок на уровне лба, тяни к лицу, разводя концы каната.', 'Cable at forehead height, pull to the face while splitting the rope.'],
    ['upright_row', 'Тяга штанги к подбородку', 'Upright row', 'shoulders', 'barbell', 'Хват чуть шире плеч, локти выше кистей, до середины груди.', 'Grip slightly wider than shoulders, elbows above hands, up to mid-chest.'],
    ['landmine_press', 'Армейский жим с упором грифа (лендмайн)', 'Landmine press', 'shoulders', 'barbell', 'Конец грифа в угол, жми по дуге вверх и вперёд.', 'Bar tip in a corner, press up and forward along the arc.'],
    ['pike_pushup', 'Отжимания пайк', 'Pike push-up', 'shoulders', 'bodyweight', 'Таз вверх углом, голова движется между рук к полу.', 'Hips high in an inverted V, head moves between the hands.', 'bw'],
    ['band_pullapart', 'Разведение резины перед грудью', 'Band pull-apart', 'shoulders', 'other', 'Руки прямые, растягивай резину до груди, лопатки сводятся.', 'Straight arms, stretch the band to the chest, squeeze the blades.'],
    // БИЦЕПС
    ['bb_curl', 'Сгибание рук со штангой', 'Barbell curl', 'biceps', 'barbell', 'Локти прижаты к бокам, без раскачки, вниз медленно.', 'Elbows pinned to the sides, no swing, lower slowly.'],
    ['ez_curl', 'Сгибание рук с EZ-грифом', 'EZ-bar curl', 'biceps', 'barbell', 'Хват на изгибах, локти неподвижны.', 'Grip on the bends, elbows still.'],
    ['db_curl', 'Сгибание рук с гантелями', 'Dumbbell curl', 'biceps', 'dumbbell', 'Разворачивай кисть вверх по ходу, поочерёдно или вместе.', 'Rotate the wrist up as you curl, alternating or together.'],
    ['hammer', 'Молотковые сгибания', 'Hammer curl', 'biceps', 'dumbbell', 'Ладони смотрят друг на друга, локти у корпуса.', 'Palms face each other, elbows by the torso.'],
    ['incline_curl', 'Сгибание на наклонной скамье', 'Incline dumbbell curl', 'biceps', 'dumbbell', 'Руки свисают назад, растяжение внизу, без рывков.', 'Arms hang behind the torso, stretch at the bottom, no jerking.'],
    ['preacher', 'Сгибание на скамье Скотта', 'Preacher curl', 'biceps', 'barbell', 'Плечи на подушке, не разгибай руки до конца внизу.', 'Upper arms on the pad, do not fully lock out at the bottom.'],
    ['conc_curl', 'Концентрированное сгибание', 'Concentration curl', 'biceps', 'dumbbell', 'Локоть упирается в бедро, медленный подъём, пик напряжения вверху.', 'Elbow against the thigh, slow lift, squeeze at the top.'],
    ['cable_curl', 'Сгибание на нижнем блоке', 'Cable curl', 'biceps', 'cable', 'Постоянное натяжение троса, локти вперёд не уводи.', 'Constant tension from the cable, keep the elbows back.'],
    ['spider_curl', 'Паучьи сгибания', 'Spider curl', 'biceps', 'dumbbell', 'Грудь на наклонной скамье, руки вниз, сгибай строго от локтя.', 'Chest on an incline bench, arms hanging, curl strictly at the elbow.'],
    ['rope_hammer', 'Молотки на канате', 'Rope hammer curl', 'biceps', 'cable', 'Канат с нижнего блока, тяни к плечам, в конце разведи концы.', 'Rope on the low cable, curl to the shoulders, split the ends at the top.'],
    // ТРИЦЕПС
    ['cg_bench', 'Жим штанги узким хватом', 'Close-grip bench press', 'triceps', 'barbell', 'Хват на ширине плеч, локти вдоль корпуса.', 'Shoulder-width grip, elbows along the torso.'],
    ['skullcrusher', 'Французский жим лёжа', 'Skull crusher', 'triceps', 'barbell', 'Опускай гриф ко лбу, плечи неподвижны, жми вверх.', 'Lower the bar toward the forehead, upper arms still, extend.'],
    ['oh_db_ext', 'Разгибание гантели из-за головы', 'Overhead dumbbell extension', 'triceps', 'dumbbell', 'Локти смотрят вверх и не расходятся, растяжение внизу.', 'Elbows point up and stay close, stretch at the bottom.'],
    ['pushdown', 'Разгибание рук на верхнем блоке', 'Triceps pushdown', 'triceps', 'cable', 'Локти прижаты, разгибай до конца, вверх без рывка.', 'Elbows pinned, lock out fully, return under control.'],
    ['rope_pushdown', 'Разгибание каната вниз', 'Rope pushdown', 'triceps', 'cable', 'Внизу разведи концы каната в стороны.', 'Split the rope ends apart at the bottom.'],
    ['oh_cable_ext', 'Разгибание из-за головы на блоке', 'Overhead cable extension', 'triceps', 'cable', 'Спиной к блоку, локти вверх, жми вперёд над головой.', 'Back to the stack, elbows up, extend forward overhead.'],
    ['kickback', 'Разгибание руки в наклоне', 'Dumbbell kickback', 'triceps', 'dumbbell', 'Плечо параллельно полу, двигается только предплечье.', 'Upper arm parallel to the floor, only the forearm moves.'],
    ['dips_tri', 'Отжимания на брусьях (трицепс)', 'Triceps dips', 'triceps', 'bodyweight', 'Корпус вертикален, локти назад, опускайся до прямого угла.', 'Torso upright, elbows back, lower to a right angle.', 'bw'],
    ['bench_dips', 'Отжимания от скамьи', 'Bench dips', 'triceps', 'bodyweight', 'Руки на скамье за спиной, таз у скамьи, плечи не задирай.', 'Hands on a bench behind you, hips close, shoulders down.', 'bw'],
    ['diamond_pushup', 'Алмазные отжимания', 'Diamond push-up', 'triceps', 'bodyweight', 'Ладони образуют ромб под грудью, локти вдоль тела.', 'Hands form a diamond under the chest, elbows along the body.', 'bw'],
    ['machine_tri', 'Разгибание рук в тренажёре', 'Machine triceps extension', 'triceps', 'machine', 'Плечи прижаты к подушке, разгибай до конца.', 'Upper arms on the pad, extend fully.'],
    ['jm_press', 'Жим Джей-Эм', 'JM press', 'triceps', 'barbell', 'Гибрид жима узким хватом и французского жима: гриф идёт к горлу.', 'Between a close-grip press and a skull crusher: bar toward the throat.'],
    // КВАДРИЦЕПС
    ['squat', 'Приседания со штангой', 'Barbell back squat', 'quads', 'barbell', 'Колени по линии носков, спина ровная, глубина не ниже параллели.', 'Knees track the toes, flat back, at least to parallel.'],
    ['front_squat', 'Фронтальные приседания', 'Front squat', 'quads', 'barbell', 'Локти высоко, корпус вертикально, гриф лежит на плечах.', 'Elbows high, torso upright, bar on the front shoulders.'],
    ['goblet', 'Приседания с гантелью у груди', 'Goblet squat', 'quads', 'dumbbell', 'Гантель у груди, локти внутри колен, сидишь глубоко.', 'Dumbbell at the chest, elbows inside the knees, sit deep.'],
    ['leg_press', 'Жим ногами', 'Leg press', 'quads', 'machine', 'Поясница прижата, колени не замыкай вверху.', 'Lower back flat on the pad, do not lock the knees.'],
    ['hack_squat', 'Гакк-приседания', 'Hack squat', 'quads', 'machine', 'Ступни ниже середины платформы, колени вперёд.', 'Feet slightly low on the platform, knees travel forward.'],
    ['smith_squat', 'Приседания в тренажёре Смита', 'Smith machine squat', 'quads', 'machine', 'Ноги чуть впереди грифа, держи спину ровно.', 'Feet slightly forward of the bar, keep a flat back.'],
    ['leg_ext', 'Разгибание ног в тренажёре', 'Leg extension', 'quads', 'machine', 'Вверху задержись на секунду, вниз медленно.', 'Hold a second at the top, lower slowly.'],
    ['lunge', 'Выпады с гантелями', 'Dumbbell lunge', 'quads', 'dumbbell', 'Шаг вперёд, заднее колено к полу, корпус прямо.', 'Step forward, back knee toward the floor, torso upright.'],
    ['walking_lunge', 'Выпады в ходьбе', 'Walking lunge', 'quads', 'dumbbell', 'Шаги ровные и длинные, каждый шаг считается повтором.', 'Long even steps, each step counts as a rep.'],
    ['bulgarian', 'Болгарские сплит-приседания', 'Bulgarian split squat', 'quads', 'dumbbell', 'Задняя нога на скамье, садись вертикально вниз.', 'Rear foot on a bench, drop straight down.'],
    ['step_up', 'Зашагивания на тумбу', 'Step-up', 'quads', 'dumbbell', 'Вставай на ногу целиком, не отталкивайся задней.', 'Drive through the whole front foot, do not push off the back one.'],
    ['bw_squat', 'Приседания с собственным весом', 'Bodyweight squat', 'quads', 'bodyweight', 'Пятки на полу, грудь вперёд, руки перед собой для баланса.', 'Heels down, chest up, arms forward for balance.', 'bw'],
    ['wall_sit', 'Стульчик у стены', 'Wall sit', 'quads', 'bodyweight', 'Спина по стене, колени под 90 градусов, считай секунды.', 'Back on the wall, knees at 90 degrees, count seconds.', 'bw,tm'],
    // ЗАДНЯЯ ПОВЕРХНОСТЬ БЕДРА
    ['rdl', 'Румынская тяга', 'Romanian deadlift', 'hams', 'barbell', 'Таз назад, колени мягкие, гриф скользит по ногам.', 'Hips back, soft knees, bar slides down the legs.'],
    ['sldl', 'Тяга на прямых ногах', 'Stiff-leg deadlift', 'hams', 'barbell', 'Почти прямые ноги, растяжение сзади, спина ровная.', 'Nearly straight legs, feel the hamstring stretch, flat back.'],
    ['db_rdl', 'Румынская тяга с гантелями', 'Dumbbell Romanian deadlift', 'hams', 'dumbbell', 'Гантели вдоль ног, толкай таз назад.', 'Dumbbells along the legs, push the hips back.'],
    ['sl_rdl', 'Румынская тяга на одной ноге', 'Single-leg RDL', 'hams', 'dumbbell', 'Корпус и свободная нога идут как качели, таз ровно.', 'Torso and free leg move like a seesaw, hips level.'],
    ['lying_curl', 'Сгибание ног лёжа', 'Lying leg curl', 'hams', 'machine', 'Таз прижат, тяни пятки к ягодицам.', 'Hips pressed down, curl the heels to the glutes.'],
    ['seated_curl', 'Сгибание ног сидя', 'Seated leg curl', 'hams', 'machine', 'Упор плотно на бёдрах, спина прижата.', 'Pad snug on the thighs, back against the seat.'],
    ['good_morning', 'Наклоны со штангой на плечах', 'Good morning', 'hams', 'barbell', 'Колени мягкие, таз назад, корпус вниз до растяжения.', 'Soft knees, hips back, torso down until the stretch.'],
    ['nordic', 'Нордические сгибания', 'Nordic curl', 'hams', 'bodyweight', 'Фиксируй пятки, опускайся вперёд как можно медленнее.', 'Anchor your heels and lower forward as slowly as you can.', 'bw'],
    // ЯГОДИЦЫ
    ['hip_thrust', 'Ягодичный мост со штангой', 'Barbell hip thrust', 'glutes', 'barbell', 'Лопатки на скамье, вверху таз полностью выпрямлен.', 'Shoulder blades on a bench, fully extend the hips at the top.'],
    ['glute_bridge', 'Ягодичный мост', 'Glute bridge', 'glutes', 'bodyweight', 'Пятки близко, поднимай таз и сжимай ягодицы.', 'Heels close, lift the hips and squeeze the glutes.', 'bw'],
    ['cable_kickback', 'Отведение ноги назад на блоке', 'Cable glute kickback', 'glutes', 'cable', 'Корпус не прогибай, двигай ногу назад от таза.', 'Do not arch the back, drive the leg back from the hip.'],
    ['abductor', 'Разведение ног в тренажёре', 'Hip abduction machine', 'glutes', 'machine', 'Чуть наклонись вперёд, разводи плавно, без рывков.', 'Lean slightly forward, open smoothly without jerking.'],
    ['adductor', 'Сведение ног в тренажёре', 'Hip adduction machine', 'glutes', 'machine', 'Своди ноги медленно, на обратном пути вес не бросай.', 'Close slowly and do not drop the weight on the way back.'],
    ['sumo_deadlift', 'Становая тяга сумо', 'Sumo deadlift', 'glutes', 'barbell', 'Ноги широко, носки в стороны, колени идут по носкам.', 'Wide stance, toes out, knees follow the toes.'],
    ['reverse_lunge', 'Обратные выпады', 'Reverse lunge', 'glutes', 'dumbbell', 'Шаг назад, вес на передней ноге, корпус чуть вперёд.', 'Step back, weight on the front leg, slight forward lean.'],
    ['kb_swing', 'Махи гирей', 'Kettlebell swing', 'glutes', 'other', 'Движение от таза, а не руками. Гиря летит до уровня груди.', 'The hips do the work, not the arms. Bell floats to chest height.'],
    // ИКРЫ
    ['standing_calf', 'Подъём на носки стоя', 'Standing calf raise', 'calves', 'machine', 'Полная амплитуда: внизу растяжение, вверху пауза.', 'Full range: stretch at the bottom, pause at the top.'],
    ['seated_calf', 'Подъём на носки сидя', 'Seated calf raise', 'calves', 'machine', 'Колени под 90 градусов, ход плавный, без отскока.', 'Knees at 90 degrees, smooth tempo, no bouncing.'],
    ['lp_calf', 'Подъём на носки в жиме ногами', 'Leg press calf raise', 'calves', 'machine', 'Колени почти прямые, давим только носками.', 'Knees nearly straight, push with the toes only.'],
    ['donkey_calf', 'Подъём на носки в наклоне', 'Donkey calf raise', 'calves', 'machine', 'Таз выше, корпус параллельно полу, высокая амплитуда.', 'Hips high, torso parallel to the floor, full range.'],
    ['sl_calf', 'Подъём на одной ноге на ступеньке', 'Single-leg calf raise', 'calves', 'bodyweight', 'Рука держится за опору, пятка опускается ниже ступени.', 'Hold a support, drop the heel below the step.', 'bw'],
    // ПРЕСС
    ['crunch', 'Скручивания', 'Crunch', 'abs', 'bodyweight', 'Поясница на полу, поднимай лопатки, а не шею.', 'Lower back on the floor, lift the shoulder blades, not the neck.', 'bw'],
    ['cable_crunch', 'Скручивания на блоке', 'Cable crunch', 'abs', 'cable', 'Стоя на коленях, сворачивай корпус, бёдра неподвижны.', 'On your knees, curl the torso, hips stay still.'],
    ['machine_crunch', 'Скручивания в тренажёре', 'Machine crunch', 'abs', 'machine', 'Сгибайся в пояснице, а не тяни руками.', 'Flex the spine, do not pull with the arms.'],
    ['hanging_leg_raise', 'Подъём ног в висе', 'Hanging leg raise', 'abs', 'bodyweight', 'Не раскачивайся, поднимай ноги и подкручивай таз.', 'No swinging, lift the legs and curl the pelvis.', 'bw'],
    ['hanging_knee_raise', 'Подъём коленей в висе', 'Hanging knee raise', 'abs', 'bodyweight', 'Колени к груди, вниз медленно.', 'Knees to the chest, lower slowly.', 'bw'],
    ['lying_leg_raise', 'Подъём ног лёжа', 'Lying leg raise', 'abs', 'bodyweight', 'Поясница прижата к полу, ноги не опускай до касания.', 'Lower back pressed down, stop just above the floor.', 'bw'],
    ['plank', 'Планка', 'Plank', 'abs', 'bodyweight', 'Тело прямое, локти под плечами, ягодицы и пресс напряжены.', 'Straight body, elbows under shoulders, glutes and abs tight.', 'bw,tm'],
    ['side_plank', 'Боковая планка', 'Side plank', 'abs', 'bodyweight', 'Таз поднят, линия от головы до пяток.', 'Hips lifted, line from head to heels.', 'bw,tm'],
    ['ab_wheel', 'Ролик для пресса', 'Ab wheel rollout', 'abs', 'other', 'Таз подкручен, раскатывайся до уровня, где поясница ровная.', 'Pelvis tucked, roll only as far as your back stays flat.'],
    ['russian_twist', 'Русские скручивания', 'Russian twist', 'abs', 'bodyweight', 'Ноги чуть над полом, поворачивай корпус, а не только руки.', 'Feet slightly off the floor, rotate the torso, not just the arms.', 'bw'],
    ['bicycle', 'Велосипед', 'Bicycle crunch', 'abs', 'bodyweight', 'Локоть к противоположному колену, темп без спешки.', 'Elbow to the opposite knee, keep an easy tempo.', 'bw'],
    ['sit_up', 'Подъём корпуса', 'Sit-up', 'abs', 'bodyweight', 'Ноги зафиксированы, поднимайся плавно без рывка руками.', 'Feet anchored, rise smoothly without yanking with the arms.', 'bw'],
    ['dead_bug', 'Мёртвый жук', 'Dead bug', 'abs', 'bodyweight', 'Поясница в пол, противоположные рука и нога вытягиваются.', 'Lower back to the floor, extend the opposite arm and leg.', 'bw'],
    ['pallof', 'Жим Паллофа на блоке', 'Pallof press', 'abs', 'cable', 'Корпус не даёт блоку развернуть себя, жми руки вперёд.', 'Resist the cable rotating you, press the hands forward.'],
    ['v_up', 'V-подъёмы', 'V-up', 'abs', 'bodyweight', 'Одновременно поднимай ноги и корпус, руки к носкам.', 'Raise legs and torso together, reach for the toes.', 'bw'],
    // ПРЕДПЛЕЧЬЯ
    ['wrist_curl', 'Сгибание кистей', 'Wrist curl', 'forearms', 'barbell', 'Предплечья на скамье, двигаются только кисти.', 'Forearms on a bench, only the wrists move.'],
    ['rev_wrist_curl', 'Разгибание кистей', 'Reverse wrist curl', 'forearms', 'barbell', 'Ладони вниз, лёгкий вес, не раскачивай.', 'Palms down, light weight, no swinging.'],
    ['reverse_curl', 'Обратные сгибания рук', 'Reverse curl', 'forearms', 'barbell', 'Хват сверху, локти у корпуса.', 'Overhand grip, elbows by the torso.'],
    ['farmer', 'Прогулка фермера', 'Farmer carry', 'forearms', 'dumbbell', 'Иди ровно с тяжёлыми гантелями, плечи вниз, считай секунды.', 'Walk tall with heavy dumbbells, shoulders down, count seconds.', 'tm'],
    ['dead_hang', 'Вис на турнике', 'Dead hang', 'forearms', 'bodyweight', 'Плечи активны, держись как можно дольше.', 'Shoulders engaged, hang as long as you can.', 'bw,tm'],
    // ВСЁ ТЕЛО И КАРДИО
    ['power_clean', 'Взятие штанги на грудь', 'Power clean', 'full', 'barbell', 'Сначала тянет таз, руки только ловят. Учись с лёгким грифом.', 'The hips drive it, the arms only catch. Learn with a light bar.'],
    ['thruster', 'Трастер', 'Thruster', 'full', 'barbell', 'Фронтальный присед, на подъёме сразу жим над головой.', 'Front squat that flows straight into an overhead press.'],
    ['burpee', 'Бёрпи', 'Burpee', 'full', 'bodyweight', 'Упор лёжа, подтяни ноги, выпрыгни вверх.', 'Drop to a plank, jump the feet in, leap up.', 'bw'],
    ['tgu', 'Турецкий подъём', 'Turkish get-up', 'full', 'other', 'Глаза на гирю, двигайся по этапам, не спеши.', 'Eyes on the weight, move stage by stage, no rush.'],
    ['sled_push', 'Толкание саней', 'Sled push', 'full', 'other', 'Корпус наклонён, шаги короткие и сильные.', 'Lean in, short powerful steps.', 'tm'],
    ['battle_ropes', 'Канаты (волны)', 'Battle ropes', 'full', 'other', 'Полуприсед, волны от плеч, дыши ровно.', 'Half squat, waves from the shoulders, breathe steadily.', 'tm'],
    ['rowing', 'Гребной тренажёр', 'Rowing machine', 'full', 'machine', 'Сначала ноги, потом корпус, потом руки.', 'Legs first, then torso, then arms.', 'tm'],
    ['treadmill', 'Бег на дорожке', 'Treadmill run', 'full', 'machine', 'Выбери темп, при котором можно говорить фразами.', 'Choose a pace where you can still speak in sentences.', 'tm'],
    ['bike', 'Велотренажёр', 'Stationary bike', 'full', 'machine', 'Сидение на высоте таза, ровное вращение.', 'Seat at hip height, smooth pedaling.', 'tm'],
    ['jump_rope', 'Скакалка', 'Jump rope', 'full', 'other', 'Прыжки низкие, кисти вращают верёвку, локти у корпуса.', 'Small hops, wrists turn the rope, elbows by the sides.', 'tm'],
    ['med_ball_slam', 'Броски мяча в пол', 'Medicine ball slam', 'full', 'other', 'Подними мяч над головой, бросай со всей силой вниз.', 'Raise the ball overhead and slam it down hard.'],
    ['db_floor_press', 'Жим гантелей с пола', 'Dumbbell floor press', 'chest', 'dumbbell', 'Локти касаются пола, пауза, затем жми вверх.', 'Elbows touch the floor, pause, then press up.'],
    ['one_arm_cable_row', 'Тяга блока одной рукой', 'One-arm cable row', 'back', 'cable', 'Корпус неподвижен, тяни локоть назад мимо бока.', 'Torso still, pull the elbow back past the ribs.'],
    ['sa_pulldown', 'Тяга верхнего блока одной рукой', 'Single-arm pulldown', 'back', 'cable', 'Тяни локоть вниз к бедру, плечо не поднимай.', 'Drive the elbow down to the hip, keep the shoulder down.'],
    ['cable_front_raise', 'Подъём руки перед собой на блоке', 'Cable front raise', 'shoulders', 'cable', 'Постоянное натяжение, подъём до уровня глаз.', 'Constant tension, lift to eye level.'],
    ['drag_curl', 'Сгибание с протяжкой штанги по телу', 'Drag curl', 'biceps', 'barbell', 'Локти уходят назад, гриф скользит вдоль корпуса.', 'Elbows travel back, the bar slides up the torso.'],
    ['sa_pushdown', 'Разгибание одной рукой на блоке', 'Single-arm pushdown', 'triceps', 'cable', 'Локоть прижат к боку, ладонь вниз или вверх.', 'Elbow at the side, palm down or up.'],
    ['box_squat', 'Приседания на скамью', 'Box squat', 'quads', 'barbell', 'Садись назад до касания скамьи, не расслабляйся и вставай.', 'Sit back to the box, stay tight, then stand.'],
    ['ghr', 'Сгибания на тренажёре GHD', 'Glute-ham raise', 'hams', 'machine', 'Спина ровная, поднимайся задней поверхностью бедра.', 'Flat back, rise using the hamstrings.', 'bw'],
    ['pull_through', 'Протяжка каната между ног', 'Cable pull-through', 'glutes', 'cable', 'Таз назад, потом резко вперёд, руки как верёвки.', 'Hips back, then drive forward, arms are just ropes.'],
    ['tib_raise', 'Подъём носков на себя', 'Tibialis raise', 'calves', 'bodyweight', 'Спина у стены, тяни носки вверх, укрепляет переднюю голень.', 'Back to a wall, pull toes up, trains the front of the shin.', 'bw'],
    ['woodchop', 'Дровосек на блоке', 'Cable woodchop', 'abs', 'cable', 'Поворот корпуса по диагонали, руки почти прямые.', 'Rotate through the torso on a diagonal, arms nearly straight.'],
    ['incline_walk', 'Ходьба в горку', 'Incline walk', 'full', 'machine', 'Уклон 8-12 процентов, за поручни не держись.', 'Incline 8-12 percent, do not hold the rails.', 'tm'],
    ['bear_crawl', 'Медвежья походка', 'Bear crawl', 'full', 'bodyweight', 'Колени над полом, спина ровная, шаги противоположными рука-нога.', 'Knees hover, flat back, opposite hand and foot step together.', 'bw,tm']
  ];

  var exercises = X.map(function (r) {
    var f = (r[7] || '').split(',');
    return { id: r[0], ru: r[1], en: r[2], m: r[3], e: r[4], tipRu: r[5], tipEn: r[6], bw: f.indexOf('bw') >= 0, tm: f.indexOf('tm') >= 0 };
  });

  // Готовые шаблоны. ss — метка суперсета внутри шаблона
  // Готовые схемы. Тренировка выбирается одним касанием, поэтому дни A и B - отдельные шаблоны.
  // rest - пауза отдыха в секундах для этого упражнения в шаблоне
  var presets = [
    { id: 'p_full', scheme: 's_newbie', ru: 'Новичку: всё тело', en: 'Beginner: full body', items: [
      { ex: 'goblet', sets: 3, reps: 10, rest: 90 }, { ex: 'chest_press_m', sets: 3, reps: 10, rest: 90 }, { ex: 'lat_pulldown', sets: 3, reps: 10, rest: 90 },
      { ex: 'seated_db_press', sets: 2, reps: 10, rest: 90 }, { ex: 'leg_press', sets: 3, reps: 12, rest: 90 }, { ex: 'plank', sets: 3, reps: 40, rest: 60 } ] },
    { id: 'p_fa', scheme: 's_fullab', ru: 'Всё тело A', en: 'Full body A', items: [
      { ex: 'squat', sets: 3, reps: 8, rest: 150 }, { ex: 'bench_press', sets: 3, reps: 8, rest: 120 }, { ex: 'bent_row', sets: 3, reps: 8, rest: 120 },
      { ex: 'plank', sets: 3, reps: 40, rest: 60 } ] },
    { id: 'p_fb', scheme: 's_fullab', ru: 'Всё тело B', en: 'Full body B', items: [
      { ex: 'rdl', sets: 3, reps: 8, rest: 150 }, { ex: 'ohp', sets: 3, reps: 8, rest: 120 }, { ex: 'lat_pulldown', sets: 3, reps: 10, rest: 90 },
      { ex: 'hanging_knee_raise', sets: 3, reps: 12, rest: 60 } ] },
    { id: 'p_upper', scheme: 's_ul', ru: 'Верх тела', en: 'Upper body', items: [
      { ex: 'bench_press', sets: 4, reps: 8, rest: 120 }, { ex: 'bent_row', sets: 4, reps: 8, rest: 120 }, { ex: 'ohp', sets: 3, reps: 8, rest: 120 },
      { ex: 'lat_pulldown', sets: 3, reps: 10, rest: 90 }, { ex: 'bb_curl', sets: 3, reps: 10, ss: 'a', rest: 60 }, { ex: 'pushdown', sets: 3, reps: 12, ss: 'a', rest: 60 } ] },
    { id: 'p_lower', scheme: 's_ul', ru: 'Низ тела', en: 'Lower body', items: [
      { ex: 'squat', sets: 4, reps: 6, rest: 150 }, { ex: 'rdl', sets: 3, reps: 8, rest: 150 }, { ex: 'leg_press', sets: 3, reps: 12, rest: 90 },
      { ex: 'lying_curl', sets: 3, reps: 12, rest: 75 }, { ex: 'standing_calf', sets: 4, reps: 15, rest: 60 }, { ex: 'hanging_knee_raise', sets: 3, reps: 12, rest: 60 } ] },
    { id: 'p_push', scheme: 's_ppl', ru: 'Толкай: грудь, плечи, трицепс', en: 'Push: chest, shoulders, triceps', items: [
      { ex: 'bench_press', sets: 4, reps: 8, rest: 120 }, { ex: 'db_incline', sets: 3, reps: 10, rest: 90 }, { ex: 'ohp', sets: 3, reps: 8, rest: 120 },
      { ex: 'lat_raise', sets: 3, reps: 15, ss: 'a', rest: 60 }, { ex: 'rope_pushdown', sets: 3, reps: 12, ss: 'a', rest: 60 } ] },
    { id: 'p_pull', scheme: 's_ppl', ru: 'Тяни: спина и бицепс', en: 'Pull: back and biceps', items: [
      { ex: 'deadlift', sets: 3, reps: 5, rest: 180 }, { ex: 'pullup', sets: 3, reps: 8, rest: 120 }, { ex: 'seated_row', sets: 3, reps: 10, rest: 90 },
      { ex: 'face_pull', sets: 3, reps: 15, ss: 'a', rest: 60 }, { ex: 'hammer', sets: 3, reps: 12, ss: 'a', rest: 60 } ] },
    { id: 'p_legs', scheme: 's_ppl', ru: 'Ноги', en: 'Legs', items: [
      { ex: 'squat', sets: 4, reps: 6, rest: 150 }, { ex: 'lunge', sets: 3, reps: 10, rest: 90 }, { ex: 'leg_ext', sets: 3, reps: 12, rest: 75 },
      { ex: 'lying_curl', sets: 3, reps: 12, rest: 75 }, { ex: 'standing_calf', sets: 4, reps: 15, rest: 60 } ] },
    { id: 'p_5a', scheme: 's_5x5', ru: 'Базовая 5×5: A', en: 'Basic 5x5: A', items: [
      { ex: 'squat', sets: 5, reps: 5, rest: 180 }, { ex: 'bench_press', sets: 5, reps: 5, rest: 180 }, { ex: 'bent_row', sets: 5, reps: 5, rest: 180 } ] },
    { id: 'p_5b', scheme: 's_5x5', ru: 'Базовая 5×5: B', en: 'Basic 5x5: B', items: [
      { ex: 'squat', sets: 5, reps: 5, rest: 180 }, { ex: 'ohp', sets: 5, reps: 5, rest: 180 }, { ex: 'deadlift', sets: 1, reps: 5, rest: 240 } ] }
  ];
  var schemes = [
    { id: 's_newbie', ru: 'Новичку: 3 дня по 6 упражнений', en: 'Beginner: 3 days, 6 exercises' },
    { id: 's_fullab', ru: 'Всё тело A/B (3 дня)', en: 'Full body A/B (3 days)' },
    { id: 's_ul', ru: 'Верх/низ (4 дня)', en: 'Upper/lower (4 days)' },
    { id: 's_ppl', ru: 'Тяни/толкай/ноги (3–6 дней)', en: 'Push/pull/legs (3-6 days)' },
    { id: 's_5x5', ru: 'Базовая 5×5 A/B', en: 'Basic 5x5 A/B' }
  ];
  // Слова для поиска: по ним упражнение находится по мышце и оборудованию (русский и английский вместе)
  var muscleWords = {
    chest: 'грудь грудные мышцы груди chest pecs', back: 'спина спины широчайшие трапеции back lats', shoulders: 'плечи плечо дельты дельтовидные shoulders delts',
    biceps: 'бицепс бицепса biceps', triceps: 'трицепс трицепса triceps', quads: 'квадрицепс бедро ноги quads thigh legs',
    hams: 'задняя поверхность бедра подколенные ноги hamstrings legs', glutes: 'ягодицы ягодичные попа glutes', calves: 'икры голень ноги calves legs',
    abs: 'пресс живот кор abs core', forearms: 'предплечья предплечье кисти forearms', full: 'всё тело кардио full body cardio'
  };
  var equipWords = {
    barbell: 'штанга штанги гриф barbell bar', dumbbell: 'гантели гантель гантелей dumbbell dumbbells', machine: 'тренажер тренажёр machine',
    cable: 'блок блоки кроссовер трос cable', bodyweight: 'свой вес без веса bodyweight', other: 'другое other'
  };
  // Народные названия и сокращения: что человек может набрать вместо официального названия
  var aliases = {
    bench_press: 'жим лёжа лежа bench', db_bench: 'жим лёжа лежа', squat: 'присед приседания', deadlift: 'становая тяга', pullup: 'турник подтягивания pull-up pullup', chinup: 'турник подтягивания pull-up pullup chin-up chinup',
    dips_chest: 'брусья', dips_tri: 'брусья', bench_dips: 'брусья', ohp: 'армейский жим жим стоя', lat_pulldown: 'верхний блок вертикальная тяга',
    seated_row: 'горизонтальная тяга нижний блок', bb_curl: 'бицуха бицепс', hip_thrust: 'ягодичный мост', leg_press: 'платформа жим ногами',
    crunch: 'скручивания пресс', plank: 'планка стойка', pushup: 'отжимания пушапы', treadmill: 'беговая дорожка бег', bike: 'велосипед велотренажер',
    rowing: 'гребля гребной', kb_swing: 'гиря махи', bent_row: 'тяга в наклоне', face_pull: 'тяга к лицу'
  };

  root.GymData = { exercises: exercises, presets: presets, schemes: schemes, muscleWords: muscleWords, equipWords: equipWords, aliases: aliases,
    muscles: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hams', 'glutes', 'calves', 'abs', 'forearms', 'full'],
    equipment: ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'] };
  if (typeof module !== 'undefined') module.exports = root.GymData;
})(typeof window !== 'undefined' ? window : globalThis);
