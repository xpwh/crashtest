-- Datamodel: Server, im laufenden Playtest. Lässt den Spieler zehnmal sterben, auch mitten im Wiedereinstieg, und sucht Reste.
local RUNDEN = 10

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function ready()
	local limit = os.clock() + 15
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then return humanoid end
		task.wait(0.1)
	end
	return nil
end
local function count()
	local backpack = player:FindFirstChildOfClass("Backpack")
	local gui = player:FindFirstChildOfClass("PlayerGui")
	local values = {}
	local board = player:FindFirstChild("leaderstats")
	for _, item in board and board:GetChildren() or {} do
		if item:IsA("ValueBase") then values[item.Name] = tostring((item :: any).Value) end
	end
	return { welt = #workspace:GetDescendants(), werkzeuge = backpack and #backpack:GetChildren() or 0, oberflaeche = gui and #gui:GetDescendants() or 0, werte = values }
end

ready()
task.wait(1)
local result = { vorher = count(), runden = 0, haengt = false }
for round = 1, RUNDEN do
	local humanoid = ready()
	if not humanoid then result.haengt = true break end
	humanoid.Health = 0
	-- Jede zweite Runde sofort neu laden, statt die Wartezeit abzuwarten
	if round % 2 == 0 then
		task.wait(0.1)
		player:LoadCharacterAsync()
	end
	result.runden = round
end
if not ready() then result.haengt = true end
task.wait(3)
result.nachher = count()
return HttpService:JSONEncode(result)
