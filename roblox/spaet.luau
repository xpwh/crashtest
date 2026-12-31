-- Datamodel: Edit, KEIN Playtest offen. Ein Spieler ist schon länger da, dann kommt ein zweiter dazu. Bekommt der alles, was der erste hat? Legt dafür kurz ein Skript an, das danach entfernt wird.
local WARTEN = 20

local ServerScriptService = game:GetService("ServerScriptService")
local StudioTestService = game:GetService("StudioTestService")
local source = [==[
local StudioTestService = game:GetService("StudioTestService")
if StudioTestService:GetTestArgs() ~= "crashtest-spaet" then return end
local HttpService = game:GetService("HttpService")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local result = { fehltDemZweiten = {}, fehler = {} }
local watch = false
LogService.MessageOut:Connect(function(text, kind)
	if watch and kind == Enum.MessageType.MessageError then result.fehler[text] = (result.fehler[text] or 0) + 1 end
end)
local function owns(player)
	local list = {}
	for _, item in player:GetDescendants() do
		if item:IsA("PlayerGui") or item:FindFirstAncestorOfClass("PlayerGui") then continue end
		if item:IsA("ValueBase") or item:IsA("Tool") then list[item.ClassName .. " " .. string.gsub(item:GetFullName(), player.Name, "Spieler", 1)] = true end
	end
	for name in player:GetAttributes() do list["Attribut " .. name] = true end
	if player.Team then list["ein Team"] = true end
	return list
end
local function stands(player, limit)
	local start = os.clock()
	while os.clock() - start < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then return math.round((os.clock() - start) * 10) / 10 end
		task.wait(0.1)
	end
	return nil
end
local ok, problem = pcall(function()
	local first = Players:GetPlayers()[1] or Players.PlayerAdded:Wait()
	result.ersterStehtNach = stands(first, 60)
	task.wait(WARTEZEIT)
	watch = true
	local second
	Players.PlayerAdded:Connect(function(new) second = second or new end)
	StudioTestService:AddPlayers(1)
	local limit = os.clock() + 60
	while not second and os.clock() < limit do task.wait(0.1) end
	if not second then error("Der zweite Spieler kam nicht an") end
	result.zweiterStehtNach = stands(second, 60)
	task.wait(5)
	local has = owns(second)
	for name in owns(first) do
		if not has[name] then table.insert(result.fehltDemZweiten, name) end
	end
	local a, b = first.Character, second.Character
	if a and b then result.abstand = math.round((a:GetPivot().Position - b:GetPivot().Position).Magnitude) end
end)
if not ok then result.problem = tostring(problem) end
StudioTestService:EndTest(HttpService:JSONEncode(result))
]==]

source = string.gsub(source, "WARTEZEIT", tostring(WARTEN))
local helper = Instance.new("Script")
helper.Name = "CrashtestSpaet"
helper.Source = source
helper.Parent = ServerScriptService
local ok, answer = pcall(function() return StudioTestService:ExecuteMultiplayerTestAsync(1, "crashtest-spaet") end)
helper:Destroy()
return if ok then tostring(answer) else "Nicht getestet: " .. tostring(answer)
