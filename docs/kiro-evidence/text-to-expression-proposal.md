# G3 텍스트→표현식 제안 (제안 전용, 저장소 변경 없음)

작성: Kiro (제안 실행). 평문 조건은 운영자(Claude)가 빌더를 대신해 세션 전에 썼다. 이 문서의 어떤 항목도 아직 승인되지 않았고 flow에 쓰지 않았다.

방법: 1단계에서는 `blocks.md` 문법과 README 샘플 설명만 보고 초안을 썼다(flows/*.json은 열지 않음). 각 초안을 `core/expr`의 `parse()`로 검사하고 `print()`로 정규형을 찍었다(원본 출력: `draft-parse.txt`). 2단계에서 flows를 열어 `parse()` AST(`JSON.stringify`)가 같은 If 블록을 찾았다(`compare.txt`).

fact 이름은 평문에 없으므로 1단계에서는 README의 이름(`expectedGuests`, `tablesRequested`, `keyHolder`, `openCriticalIssues`)을 쓰고, 나머지는 평문에서 추측했다. 추측한 이름은 표에 표시했다.

## 1단계: 초안과 파서 결과

| # | 평문 | 초안 | parse | 비고 |
|---|---|---|---|---|
| 1 | 손님 120명 초과 또는 테이블 30개 초과 | `expectedGuests > 120 or tablesRequested > 30` | 성공 | 비교 둘의 `or`. 한쪽이 UNKNOWN이면 Kleene 규칙대로 unknown. |
| 2 | 손님 수와 테이블 수를 둘 다 안다 | `expectedGuests is KNOWN and tablesRequested is KNOWN` | 성공 | `is` 항은 unknown이 되지 않는다. |
| 3 | 열쇠 담당자가 없다고 기록됨(확인 후 없음) | `keyHolder is ABSENT` | 성공 | "확인 후 없음"이므로 UNKNOWN이 아니라 ABSENT. |
| 4 | 열린 치명 이슈가 1건 이상 | `openCriticalIssues >= 1` | 성공 | 아래 2단계 참고. fact 이름은 README에서. |
| 5 | 동결 공지가 없음이 확인됨 | `freezeNotice is ABSENT` | 성공 | fact 이름 추측. |
| 6 | 롤백 계획이 기록돼 있다 | `rollbackPlan is KNOWN` | 성공 | fact 이름 추측. 되묻기 질문 있음(아래). |
| 7 | 지붕 사진이 제공됨 | `roofPhoto is KNOWN` | 성공 | fact 이름 추측. |
| 8 | 손님이 알레르기 없음을 확인함 | `allergies is ABSENT` | 성공 | fact 이름 추측. 신고된 알레르기(KNOWN)와 구별됨. 안전 보증이 아니라 "없음 확인" 사실만 다룬다. |
| 9 | 소포 무게를 안다 | `parcelWeight is KNOWN` | 성공 | fact 이름 추측. |
| 10 | 손님이 많다 | 초안 없음 | (해당 없음) | 임계값이 없다. |
| 11 | 동결 공지가 "없다(not there)" | 초안 없음(후보만) | (해당 없음) | ABSENT와 UNKNOWN 중 불명. |

참고: 4번은 `>= 1`로 썼을 때 `parse` 성공. 숫자 리터럴만 허용되므로 "at least one"을 문자 그대로 옮겼다.

## 되묻기 (모호한 항목과 불확실한 가정)

- **#10**: "많다"의 기준 숫자가 필요하다. 질문: "몇 명 초과를 많다고 보나요(예: 120)? 그리고 어느 fact(`expectedGuests`)를 쓰나요? 기준이 없으면 표현식을 쓰지 않고, 임의의 숫자를 넣지 않겠습니다." 문법에는 "많다" 같은 모호한 비교가 없고 숫자 리터럴이 필요하다.
- **#11**: "없다"가 둘 중 무엇인가. 질문: "동결 공지가 없는 것을 확인했다는 뜻이면 `freezeNotice is ABSENT`, 아직 확인하지 못했다는 뜻이면 `freezeNotice is UNKNOWN`입니다. 어느 쪽인가요?" 두 식은 엔진에서 정반대로 움직인다(ABSENT는 통과 후보, UNKNOWN은 멈춤). 후보 둘을 보였을 뿐 고르지 않았다. 확인이 안 된 경우는 보통 `is KNOWN`의 no/unknown 쪽으로 이미 다뤄지므로, `is UNKNOWN`을 새 If로 쓸 이유도 되묻고 싶다.
- **#6**: "기록돼 있다"가 값이 있다(`is KNOWN`)인지, 값이 참이다(`rollbackPlan == true`)인지. 질문: "rollbackPlan은 계획 문서의 존재인가요, 예/아니오 값인가요?" 값이 false일 때 `is KNOWN`은 yes가 되므로 의미가 달라진다. 기본안은 `is KNOWN`으로 둔다.
- **#4**: `>= 1`과 `> 0`은 정수에서는 같지만 AST가 다르다. 소수 값이 들어올 수 있는지 묻는다(예: 0.5건은 의미가 없으므로 정수 fact라면 같음).
- **#5, #7, #8, #9, #6**: fact 이름을 평문이 주지 않았다. 질문: "각 fact의 id를 알려주세요. 없으면 평문에서 만든 이름을 쓰되 승인 전에 확인받겠습니다."
- **#8**: "알레르기 없음 확인"이 `is ABSENT`로 확정되려면 ABSENT를 허용하는 Ask fact(`absentAllowed`)가 있어야 한다. 이 확인은 flow 쪽 선언 문제라서 표현식에서는 정할 수 없다.

## 2단계: 기존 flow와 대조

| # | 대응 If 블록 | 기존 expression | AST 동일 | 설명 |
|---|---|---|---|---|
| 1 | venue `checkOversize` | `expectedGuests > 120 or tablesRequested > 30` | 같음 | |
| 2 | venue `checkCountsKnown` | `expectedGuests is KNOWN and tablesRequested is KNOWN` | 같음 | |
| 3 | venue `checkKeyAbsent` | `keyHolder is ABSENT` | 같음 | |
| 4 | release `checkIssues` | `openCriticalIssues > 0` | **다름** | 내 초안은 `>= 1`. 정수 fact에서는 의미가 같지만 AST가 다르다. 같은 AST를 원하면 평문을 "more than zero"로 쓰거나 초안을 `> 0`으로 바꾸면 된다. "at least one" 문장에서는 `>= 1`이 더 직역이다. 기존 식이 틀렸다고 보지 않는다. |
| 5 | release `checkFreezeAbsent` | `freezeNotice is ABSENT` | 같음 | |
| 6 | release `checkRollback` | `rollbackPlan is KNOWN` | 같음 | |
| 7 | claim `checkRoof` | `roofPhoto is KNOWN` | 같음 | |
| 8 | dinner `checkNone` | `allergies is ABSENT` | 같음 | 같은 flow의 `checkDeclared`는 `allergies is KNOWN`(신고됨). 평문은 "없음 확인"이므로 `checkNone`. |
| 9 | dispatch `checkWeight` | `parcelWeightKg is KNOWN` | **다름** | 차이는 fact 이름뿐이다. 내가 `parcelWeight`로 추측했고 실제 id는 `parcelWeightKg`. 평문에 단위나 id가 없었다. 실제 이름을 받으면 같아진다. |
| 10 | 대응 없음 | — | — | 임계값이 없는 모호한 문장. 의도한 대로 식을 만들지 않았다. |
| 11 | 대응 없음(가장 가까운 것은 release `checkFreezeAbsent` / `checkFreeze`) | — | — | 모호한 문장. 어느 쪽 의미인지에 따라 `checkFreezeAbsent`(ABSENT)가 되거나, 같은 flow의 `checkFreeze`(`is KNOWN`)의 unknown/no 쪽으로 처리된다. 확인 전에는 고르지 않았다. |

요약: 9개 중 7개는 기존 AST와 동일. 차이 2개는 #4(`>= 1` 대 `> 0`, 동치이지만 다른 AST)와 #9(fact id가 `parcelWeightKg`). 어느 쪽도 기존 flow의 동작을 바꿔야 할 이유가 아니다. 계획대로 승인된 항목이 있더라도 기존 `expression`은 바꾸지 않고 `conditionText`만 추가하는 것이 맞다.

## 승인 요청 목록(운영자가 다음 실행에서 고를 것)

- 바로 쓸 수 있음(기존과 AST 동일, 이름 문제 없음): #1, #2, #3, #5, #6(되묻기 #6에 답한 뒤), #7, #8.
- 질문에 답이 필요: #4(식 선택), #9(fact id), #10(임계값), #11(ABSENT/UNKNOWN).
- 승인 전에는 아무것도 저장하지 않았다.
