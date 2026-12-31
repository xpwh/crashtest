-- Datamodel: Server, im laufenden Playtest. Lässt den Spieler ins Leere und aus großer Höhe fallen. Anders als bei tode.luau wird der Charakter dabei zerstört, nicht nur getötet.
local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function ready()
	local limit = os.clock() + 20
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 and character:FindFirstChild("HumanoidRootPart") then return character, humanoid end
		task.wait(0.1)
	end
	return nil, nil
end
local function values()
	local list = {}
	local board = player:FindFirstChild("leaderstats")
	for _, item in board and board:GetChildren() or {} do
		if item:IsA("ValueBase") then list[item.Name] = tostring((item :: any).Value) end
	end
	return list
end

local result = { vorher = values(), faelle = {}, haengt = false }
local cases = {
	{ "ins Leere", function(character) character:PivotTo(CFrame.new(0, workspace.FallenPartsDestroyHeight - 50, 0)) end },
	{ "zweimal kurz nacheinander ins Leere", function(character) character:PivotTo(CFrame.new(0, workspace.FallenPartsDestroyHeight - 50, 0)) end },
	{ "aus 1000 Studs Höhe", function(character) character:PivotTo(character:GetPivot() + Vector3.new(0, 1000, 0)) end },
	{ "im Sitzen ins Leere", function(character, humanoid)
		humanoid.Sit = true
		task.wait(0.2)
		character:PivotTo(CFrame.new(0, workspace.FallenPartsDestroyHeight - 50, 0))
	end },
}
for _, case in cases do
	local character, humanoid = ready()
	if not character then result.haengt = true break end
	local start = os.clock()
	case[2](character, humanoid)
	task.wait(6)
	local later = ready()
	table.insert(result.faelle, { fall = case[1], lebtWieder = later ~= nil, neuerCharakter = later ~= character, sekunden = math.round(os.clock() - start), werte = values() })
	if not later then result.haengt = true break end
end
return HttpService:JSONEncode(result)
